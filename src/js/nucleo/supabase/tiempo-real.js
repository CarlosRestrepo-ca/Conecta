// Avisa a las vistas cuando cambian los datos (onSnapshot).
import { auth, authReady } from "./sesion.js";
import { closeChannel, configureChannel, isLive, openChannel, updateChannel } from "./canal.js";
import { isPeriodicOnly } from "./plan-en-vivo.js";
import { refreshListeners } from "./puesta-al-dia.js";
import { DocSnapshot, fetchRow, fetchRows, QuerySnapshot, refOf } from "./lecturas.js";

/* ---------- Tiempo real ---------- */
const listeners = new Set();
// Cada cuánto se consulta lo que no llega en vivo. Los chats abiertos van más rápido.
const TICK_MS = 4000;
const FALLBACK_MS = 30000;
const OPEN_CHAT_MS = 8000;
const HIDDEN_MS = 90000;
const CHAT_TABLES = new Set(["chat_messages", "campus_group_messages"]);
// Con la pestaña oculta solo se sigue pendiente de mensajes y notificaciones.
const WHILE_HIDDEN = new Set(["notifications", "chat_messages"]);
const fieldOf = (row, field) => field.split(".").reduce((v, k) => v?.[k], row.data);
const comparable = (v) => (v && typeof v === "object" && typeof v.__ts === "number" ? v.__ts : v);
function matches(source, row) {
  return source.filters.every((f) => {
    const value = fieldOf(row, f.field);
    return f.op === "array-contains" ? Array.isArray(value) && value.includes(f.value) : value === f.value;
  }) && source.orders.every((o) => fieldOf(row, o.field) != null);
}

function sortRows(source, rows) {
  const orders = source.orders;
  return rows.sort((a, b) => {
    for (const o of orders) {
      const x = comparable(fieldOf(a, o.field));
      const y = comparable(fieldOf(b, o.field));
      if (x !== y) return (x < y ? -1 : 1) * (o.dir === "desc" ? -1 : 1);
    }
    if (a.id === b.id) return 0;
    return (a.id < b.id ? -1 : 1) * (orders.at(-1)?.dir === "desc" ? -1 : 1);
  });
}

export function safeCall(fn, value) {
  try {
    const result = fn?.(value);
    if (result?.catch) result.catch((error) => console.error("Error en una escucha:", error));
  } catch (error) { console.error("Error en una escucha:", error); }
}

function emit(l, rows) {
  if (!l.active) return;
  if (l.isDoc) {
    const row = rows[0] || null;
    if (l.ready && (l.rows[0]?.version ?? 0) === (row?.version ?? 0)) return;
    l.rows = row ? [row] : [];
    l.ready = true;
    safeCall(l.next, new DocSnapshot(l.source, row));
    return;
  }
  const before = new Map(l.rows.map((row, index) => [row.id, { row, index }]));
  const now = new Map(rows.map((row, index) => [row.id, index]));
  const snapshot = new QuerySnapshot(l.source, rows);
  const changes = [];
  before.forEach(({ row, index }, id) => {
    if (!now.has(id)) changes.push({ type: "removed", doc: new DocSnapshot(refOf(l.source, row), row), oldIndex: index, newIndex: -1 });
  });
  rows.forEach((row, index) => {
    const old = before.get(row.id);
    if (!old) changes.push({ type: "added", doc: snapshot.docs[index], oldIndex: -1, newIndex: index });
    else if (old.row.version !== row.version) changes.push({ type: "modified", doc: snapshot.docs[index], oldIndex: old.index, newIndex: index });
  });
  if (l.ready && !changes.length) return;
  l.rows = rows;
  l.ready = true;
  if (l.source.filters.length) updateChannel();
  snapshot._changes = changes;
  safeCall(l.next, snapshot);
}

async function reload(l) {
  if (!l.active) return;
  if (l.loading) { l.again = true; return; }
  l.loading = true;
  try {
    const rows = l.isDoc ? [await fetchRow(l.source)].filter(Boolean) : await fetchRows(l.source);
    l.checkedAt = Date.now();
    if (!l.again) emit(l, rows);
  } catch (error) {
    if (l.active && !l.ready) {
      if (error.code === "unavailable") scheduleReload(l, 3000);
      else if (l.fail) safeCall(l.fail, error);
      else console.warn("No se pudo escuchar", l.source.path, error);
    }
  } finally {
    l.loading = false;
    if (l.again) { l.again = false; reload(l); }
  }
}

function scheduleReload(l, wait = 80) {
  if (l.timer) return;
  l.timer = setTimeout(() => { l.timer = 0; reload(l); }, wait);
}

const concerns = (l, table, parentId) => l.source.table === table && (l.source.parentId === null || parentId == null || l.source.parentId === parentId);
export function refreshAfterWrite(op) {
  listeners.forEach((l) => {
    if (concerns(l, op.t, op.parent) && (!l.isDoc || l.source.id === op.id)) scheduleReload(l);
  });
}

function onChange(payload) {
  const { table, eventType } = payload;
  const fresh = eventType === "DELETE" ? null : payload.new;
  const id = (fresh || payload.old)?.id;
  const parentId = (fresh || payload.old)?.parent_id;
  if (!id) { listeners.forEach((l) => { if (l.source.table === table) scheduleReload(l); }); return; }
  listeners.forEach((l) => {
    if (!concerns(l, table, parentId) || (l.isDoc && l.source.id !== id)) return;
    // Sin datos completos (filas muy grandes) o en plena carga: se vuelve a consultar.
    if (!l.ready || l.loading || (fresh && !fresh.data)) { scheduleReload(l); return; }
    const known = l.rows.find((row) => row.id === id);
    if (fresh && known && known.version >= fresh.version) return;
    if (l.isDoc) { emit(l, fresh ? [fresh] : []); return; }
    const keep = fresh && matches(l.source, fresh);
    if (!known && !keep) return;
    const rest = l.rows.filter((row) => row.id !== id);
    if (!keep) {
      if (l.source.max && l.rows.length >= l.source.max) scheduleReload(l);
      else emit(l, rest);
      return;
    }
    const sorted = sortRows(l.source, [...rest, fresh]);
    if (known && l.source.max && l.rows.length >= l.source.max && sorted.at(-1).id === id) { scheduleReload(l); return; }
    emit(l, l.source.max ? sorted.slice(0, l.source.max) : sorted);
  });
}

async function refresh(list) {
  const due = list.filter((l) => l.active && l.ready && !l.loading);
  list.filter((l) => l.active && !l.ready).forEach((l) => scheduleReload(l));
  if (!due.length) return;
  due.forEach((l) => { l.checkedAt = Date.now(); });
  try {
    await refreshListeners(due, (l, rows, outdated) => {
      if (!l.active || l.loading) return;
      if (outdated) scheduleReload(l);
      else emit(l, rows);
    });
  } catch (error) { console.warn("No se pudieron poner al día algunos datos:", error); }
}

// Cuánto puede pasar esta escucha sin consultarse. Infinito si los cambios le llegan solos.
function waitOf(l) {
  if (document.visibilityState === "hidden") return WHILE_HIDDEN.has(l.source.table) && !isLive(l) ? HIDDEN_MS : Infinity;
  if (isLive(l) || isPeriodicOnly(l.source)) return l.source.every || (isPeriodicOnly(l.source) ? FALLBACK_MS * 4 : Infinity);
  if (l.source.table === "chat_typing") return Infinity;
  return l.source.max && CHAT_TABLES.has(l.source.table) ? OPEN_CHAT_MS : Math.min(FALLBACK_MS, l.source.every || FALLBACK_MS);
}

function tick() {
  if (!auth.currentUser || navigator.onLine === false) return;
  const now = Date.now();
  const due = [...listeners].filter((l) => l.active && !l.loading && now - l.checkedAt >= waitOf(l) * l.pace);
  if (due.length) refresh(due);
}

export function onSnapshot(source, ...args) {
  if (args[0] && typeof args[0] === "object") args = typeof args[0].next === "function" ? [args[0].next, args[0].error] : args.slice(1);
  const l = { source, isDoc: source.type === "document", next: args[0], fail: args[1], rows: [], ready: false, active: true, loading: false, again: false, timer: 0, checkedAt: Date.now(), pace: 0.85 + Math.random() * 0.3 };
  listeners.add(l);
  authReady.then(() => {
    if (!l.active) return;
    if (auth.currentUser) openChannel();
    updateChannel();
    reload(l);
  });
  return () => { l.active = false; clearTimeout(l.timer); listeners.delete(l); updateChannel(); };
}

export function stopRealtime() {
  listeners.forEach((l) => { l.active = false; clearTimeout(l.timer); });
  listeners.clear();
  closeChannel();
}

export function iniciarTiempoRealSupabase() {
  configureChannel({
    getListeners: () => [...listeners],
    onChange,
    onCovered: (test) => refresh([...listeners].filter(test)),
  });
  // Al volver a la aplicación o recuperar la red, actualiza las vistas abiertas.
  window.addEventListener("online", () => refresh([...listeners]));
  document.addEventListener("visibilitychange", tick);
  setInterval(tick, TICK_MS);
}
