// Mantiene una sola conexión en vivo con los cambios que esta persona necesita.
import { bindingsOf, tokenOf, tokensOf } from "./plan-en-vivo.js";
import { supabase } from "./cliente.js";

const REPLAN_MS = 400;
const TRIM_MS = 60000;
const READY_MS = 4000;
const MAX_FAILURES = 4;
const HIDDEN_RELEASE_MS = 5 * 60 * 1000;
let getListeners = () => [];
let onChange = () => {};
let onCovered = () => {};
let current = null;
let candidate = null;
let sequence = 0;
let failures = 0;
let pausedUntil = 0;
let released = false;
let enabled = false;
let planTimer = 0;
let trimTimer = 0;
let hiddenTimer = 0;

// ¿Los cambios de esta escucha están llegando solos en este momento?
export const isLive = (l) => Boolean(current?.ready && current.tokens.has(tokenOf(l.source)));

function drop(entry) {
  if (!entry) return;
  entry.dropped = true;
  clearTimeout(entry.readyTimer);
  supabase.removeChannel(entry.channel);
}

function dropAll() {
  const old = [current, candidate];
  current = null;
  candidate = null;
  old.forEach(drop);
}

// Sin cupo o sin red: se deja descansar la conexión; mientras tanto trabajan las consultas periódicas.
function fail(entry) {
  if (entry.dropped) return;
  entry.ready = false;
  if (++failures < MAX_FAILURES) return;
  failures = 0;
  pausedUntil = Date.now() + 120000 + Math.random() * 120000;
  dropAll();
  schedule(pausedUntil - Date.now());
}

function ready(entry) {
  if (entry.dropped || entry.ready) return;
  clearTimeout(entry.readyTimer);
  entry.ready = true;
  failures = 0;
  const before = entry === candidate && current?.ready ? current.tokens : new Set();
  if (entry === candidate) {
    const old = current;
    current = candidate;
    candidate = null;
    drop(old);
  }
  // Recupera lo que pudo cambiar antes de quedar conectada.
  onCovered((l) => {
    const token = tokenOf(l.source);
    return token && entry.tokens.has(token) && !before.has(token);
  });
  schedule();
}

function connect(tokens) {
  drop(candidate);
  const channel = supabase.channel(`conecta-${++sequence}`);
  const entry = { channel, tokens, ready: false, dropped: false, readyTimer: 0 };
  candidate = entry;
  bindingsOf(tokens).forEach((binding) => channel.on("postgres_changes", binding, onChange));
  channel.on("system", {}, (message) => {
    if (message.extension !== "postgres_changes") return;
    if (message.status === "ok") ready(entry);
    else fail(entry);
  });
  channel.subscribe((status) => {
    if (entry.dropped) return;
    clearTimeout(entry.readyTimer);
    if (status === "SUBSCRIBED") entry.readyTimer = setTimeout(() => ready(entry), READY_MS);
    else fail(entry);
  });
}

function plan() {
  planTimer = 0;
  if (!enabled || released) return;
  if (Date.now() < pausedUntil) { schedule(pausedUntil - Date.now()); return; }
  const needed = tokensOf(getListeners());
  if (!needed.size) return;
  const latest = candidate || current;
  if (latest && [...needed].every((token) => latest.tokens.has(token))) {
    // Sobra algo (por ejemplo, un chat cerrado): se limpia con calma para no reconectar a cada rato.
    if (latest.tokens.size > needed.size && !trimTimer)
      trimTimer = setTimeout(() => {
        trimTimer = 0;
        const now = tokensOf(getListeners());
        if (enabled && !released && !candidate && current && current.tokens.size > now.size && now.size) connect(now);
      }, TRIM_MS);
    return;
  }
  connect(needed);
}

function schedule(wait = REPLAN_MS) {
  if (planTimer && wait > REPLAN_MS) return;
  clearTimeout(planTimer);
  planTimer = setTimeout(plan, wait);
}

export const updateChannel = () => { if (enabled && !released) schedule(); };

export function openChannel() {
  if (enabled) return;
  enabled = true;
  schedule();
}

export function closeChannel() {
  enabled = false;
  failures = 0;
  pausedUntil = 0;
  clearTimeout(planTimer);
  clearTimeout(trimTimer);
  planTimer = 0;
  trimTimer = 0;
  dropAll();
}

export function configureChannel(options) {
  ({ getListeners, onChange, onCovered } = options);
  // Una pestaña olvidada no debe ocupar el lugar de alguien que sí está usando la aplicación.
  const watchVisibility = () => {
    clearTimeout(hiddenTimer);
    if (document.visibilityState === "hidden") {
      hiddenTimer = setTimeout(() => {
        released = true;
        dropAll();
      }, HIDDEN_RELEASE_MS);
      return;
    }
    if (!released) return;
    released = false;
    updateChannel();
  };
  document.addEventListener("visibilitychange", watchVisibility);
  watchVisibility();
}
