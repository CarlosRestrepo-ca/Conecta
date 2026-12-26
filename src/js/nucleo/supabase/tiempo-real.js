// Avisa a las vistas cuando cambian los datos (onSnapshot).
import { auth, authReady } from "./sesion.js";
import { forgetPeople } from "./cache-usuarios.js";
import { DocSnapshot, fetchRow, fetchRows, QuerySnapshot, refOf } from "./lecturas.js";
import { supabase } from "./cliente.js";

/* ---------- Tiempo real ---------- */
const listeners = new Set();
let channel = null;
let channelWasJoined = false;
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
  snapshot._changes = changes;
  safeCall(l.next, snapshot);
}

async function reload(l) {
  if (!l.active) return;
  if (l.loading) { l.again = true; return; }
  l.loading = true;
  try {
    const rows = l.isDoc ? [await fetchRow(l.source)].filter(Boolean) : await fetchRows(l.source);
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
  if (table === "users") forgetPeople();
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

function ensureChannel() {
  if (channel) return;
  const current = supabase.channel("conecta-db").on("postgres_changes", { event: "*", schema: "public" }, onChange);
  channel = current;
  current.subscribe((status) => {
    if (channel !== current) return;
    if (status === "SUBSCRIBED") {
      channelWasJoined = true;
      // Recupera lo que pudo cambiar mientras no había conexión.
      listeners.forEach((l) => scheduleReload(l));
    } else if (status === "CLOSED" || status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
      channelWasJoined = false;
    }
  });
}

export function onSnapshot(source, ...args) {
  if (args[0] && typeof args[0] === "object") args = typeof args[0].next === "function" ? [args[0].next, args[0].error] : args.slice(1);
  const l = { source, isDoc: source.type === "document", next: args[0], fail: args[1], rows: [], ready: false, active: true, loading: false, again: false, timer: 0 };
  listeners.add(l);
  authReady.then(() => {
    if (!l.active) return;
    if (auth.currentUser) ensureChannel();
    reload(l);
  });
  return () => { l.active = false; clearTimeout(l.timer); listeners.delete(l); };
}

export function stopRealtime() {
  listeners.forEach((l) => { l.active = false; clearTimeout(l.timer); });
  listeners.clear();
  if (channel) { const old = channel; channel = null; channelWasJoined = false; supabase.removeChannel(old); }
}

// Al volver a la aplicación o recuperar la red, actualiza las vistas abiertas.
const refreshAll = () => listeners.forEach((l) => scheduleReload(l));

export function iniciarTiempoRealSupabase() {
window.addEventListener("online", refreshAll);
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && !channelWasJoined) refreshAll();
});
}
