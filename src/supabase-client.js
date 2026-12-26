// supabase-client.js — Conexión única de CONECTA con Supabase (cuentas, base de datos y tiempo real).
// Ofrece las mismas funciones que usan los demás módulos (doc, getDoc, onSnapshot, runTransaction…),
// pero todo se guarda en Postgres y los permisos los aplica la base de datos (RLS).
import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.121.0/+esm";
import config from "./config.js";

// Los datos del proyecto están en config.js y son públicos. Nunca pongas ahí la clave secreta (service_role).

export const supabase = createClient(config.supabaseUrl, config.supabaseKey, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: "conecta-auth" },
  global: {
    // keepalive permite guardar "desconectado" cuando se cierra la pestaña.
    fetch: (input, init = {}) => fetch(input, document.visibilityState === "hidden" && init.method === "POST"
      && String(init.body || "").length < 60000 ? { ...init, keepalive: true } : init),
  },
});

const TABLES = {
  users: "users", posts: "posts", chatSettings: "chat_settings", birthdayLetters: "birthday_letters",
  notifications: "notifications", notificationReadState: "notification_read_state", stories: "stories",
  campusGroups: "campus_groups", campusEvents: "campus_events", polls: "polls", cipas: "cipas", userReports: "user_reports",
  "posts/comments": "post_comments", "chats/messages": "chat_messages", "chats/typing": "chat_typing",
  "stories/views": "story_views", "campusGroups/messages": "campus_group_messages", "polls/votes": "poll_votes",
};

class DataError extends Error {
  constructor(code, message) { super(message); this.name = "DataError"; this.code = code; }
}
function toDataError(error) {
  const code = error?.code;
  if (code === "42501") {
    const own = error.message && !/row-level security|permission denied/i.test(error.message);
    return new DataError("permission-denied", own ? error.message : "No tienes permiso para hacer esto.");
  }
  if (code === "40001" || code === "23505") return new DataError("aborted", "Los datos cambiaron. Inténtalo de nuevo.");
  if (code === "PT429") return new DataError("resource-exhausted", error.message);
  if (code === "23514") return new DataError("invalid-argument", "El contenido es demasiado largo.");
  if (code === "P0002") return new DataError("not-found", "El elemento ya no existe.");
  if (/fetch|network/i.test(error?.message || "")) return new DataError("unavailable", "No hay conexión. Inténtalo de nuevo.");
  return new DataError(code || "unknown", error?.message || "Error de base de datos.");
}

/* ---------- Valores ---------- */
export class Timestamp {
  constructor(ms) { this.ms = ms; this.seconds = Math.floor(ms / 1000); this.nanoseconds = (ms % 1000) * 1e6; }
  toMillis() { return this.ms; }
  toDate() { return new Date(this.ms); }
  valueOf() { return this.ms; }
  toJSON() { return { seconds: this.seconds, nanoseconds: this.nanoseconds }; }
  static now() { return new Timestamp(Date.now()); }
  static fromDate(date) { return new Timestamp(date.getTime()); }
  static fromMillis(ms) { return new Timestamp(ms); }
}
class FieldOp { constructor(k, v) { this.k = k; this.v = v; } }
export const serverTimestamp = () => new FieldOp("now");
export const increment = (n) => new FieldOp("inc", n);
export const arrayUnion = (...items) => new FieldOp("union", items);
export const arrayRemove = (...items) => new FieldOp("remove", items);
export const deleteField = () => new FieldOp("delete");

const isPlain = (v) => v !== null && typeof v === "object" && !Array.isArray(v)
  && !(v instanceof Date) && !(v instanceof Timestamp) && !(v instanceof FieldOp);

function encode(v) {
  if (v instanceof Timestamp) return { __ts: v.ms };
  if (v instanceof Date) return { __ts: v.getTime() };
  if (Array.isArray(v)) return v.map(encode);
  if (isPlain(v)) return Object.fromEntries(Object.entries(v).filter(([, x]) => x !== undefined).map(([k, x]) => [k, encode(x)]));
  return v;
}
function decode(v) {
  if (Array.isArray(v)) return v.map(decode);
  if (v && typeof v === "object") {
    if (typeof v.__ts === "number") return new Timestamp(v.__ts);
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, decode(x)]));
  }
  return v;
}
// Separa los valores normales de las operaciones que resuelve el servidor (hora, incrementos, listas).
function splitOps(data) {
  const fields = [];
  const walk = (value, path) => {
    const out = {};
    for (const [key, item] of Object.entries(value)) {
      if (item === undefined) continue;
      if (item instanceof FieldOp) fields.push({ p: [...path, key], k: item.k, v: encode(item.v) });
      else if (isPlain(item)) out[key] = walk(item, [...path, key]);
      else out[key] = encode(item);
    }
    return out;
  };
  return { data: walk(data, []), fields };
}
function mergeFields(data) {
  const fields = [];
  const walk = (value, path) => {
    for (const [key, item] of Object.entries(value)) {
      if (item === undefined) continue;
      const p = [...path, key];
      if (item instanceof FieldOp) fields.push({ p, k: item.k, v: encode(item.v) });
      else if (isPlain(item) && Object.keys(item).length) walk(item, p);
      else fields.push({ p, k: "set", v: encode(item) });
    }
  };
  walk(data, []);
  return fields;
}
function updateFields(data) {
  const fields = [];
  for (const [key, item] of Object.entries(data)) {
    if (item === undefined) continue;
    const p = key.split(".");
    if (item instanceof FieldOp) { fields.push({ p, k: item.k, v: encode(item.v) }); continue; }
    if (isPlain(item)) {
      const split = splitOps(item);
      fields.push({ p, k: "set", v: split.data }, ...split.fields.map((f) => ({ ...f, p: [...p, ...f.p] })));
    } else fields.push({ p, k: "set", v: encode(item) });
  }
  return fields;
}

/* ---------- Referencias ---------- */
const appInstance = { name: "[DEFAULT]" };
const dbInstance = { type: "db" };
export const initializeApp = () => appInstance;
export const getApp = () => appInstance;
export const getApps = () => [appInstance];
export const getDatabase = () => dbInstance;

const newId = () => crypto.randomUUID().replace(/-/g, "").slice(0, 20);

function makeCollection(segments) {
  if (segments.some((part) => !part)) throw new DataError("invalid-argument", "Falta un identificador.");
  const table = TABLES[segments.length === 1 ? segments[0] : `${segments[0]}/${segments[2]}`];
  if (!table) throw new DataError("invalid-argument", `Colección desconocida: ${segments.join("/")}`);
  return { type: "collection", id: segments.at(-1), path: segments.join("/"), segments, table, parentId: segments.length === 3 ? String(segments[1]) : null, filters: [], orders: [], max: 0 };
}
export function collection(base, ...path) {
  const parts = path.flatMap((part) => String(part ?? "").split("/"));
  return makeCollection([...(base?.segments || []), ...parts]);
}
export function doc(base, ...path) {
  let segments;
  if (base?.type === "collection") segments = [...base.segments, path.length ? String(path[0] ?? "") : newId()];
  else segments = [...(base?.segments || []), ...path.flatMap((part) => String(part ?? "").split("/"))];
  const id = segments.at(-1);
  const parent = makeCollection(segments.slice(0, -1));
  if (!id) throw new DataError("invalid-argument", "Falta el identificador del documento.");
  return { type: "document", id, path: segments.join("/"), segments, parent, table: parent.table, parentId: parent.parentId };
}
export const where = (field, op, value) => ({ kind: "where", field, op, value });
export const orderBy = (field, dir = "asc") => ({ kind: "order", field, dir });
export const limit = (n) => ({ kind: "limit", n });
export function query(source, ...parts) {
  const next = { ...source, type: "query", filters: [...source.filters], orders: [...source.orders] };
  for (const part of parts) {
    if (part.kind === "where") next.filters.push(part);
    else if (part.kind === "order") next.orders.push(part);
    else if (part.kind === "limit") next.max = part.n;
  }
  return next;
}

/* ---------- Lecturas ---------- */
class DocSnapshot {
  constructor(ref, row) { this.ref = ref; this.id = ref.id; this._row = row || null; this.metadata = { hasPendingWrites: false, fromCache: false }; }
  exists() { return this._row !== null; }
  data() {
    if (!this._row) return undefined;
    const data = decode(this._row.data);
    return this.ref.table === "users" ? withPrivateFields(this.id, data) : data;
  }
  get(path) { return path.split(".").reduce((v, k) => v?.[k], this.data()); }
}
class QuerySnapshot {
  constructor(source, rows, changes) {
    this.query = source;
    this.docs = rows.map((row) => new DocSnapshot(refOf(source, row), row));
    this.size = rows.length;
    this.empty = rows.length === 0;
    this.metadata = { hasPendingWrites: false, fromCache: false };
    this._changes = changes;
  }
  forEach(fn) { this.docs.forEach((item) => fn(item)); }
  docChanges() {
    if (this._changes) return this._changes;
    return this.docs.map((item, index) => ({ type: "added", doc: item, oldIndex: -1, newIndex: index }));
  }
}
const refOf = (source, row) => doc({ type: "collection", segments: source.segments }, row.id);

const jsonPath = (field, asText) => {
  const parts = field.split(".");
  const last = parts.pop();
  return `${["data", ...parts].join("->")}${asText ? "->>" : "->"}${last}`;
};
function applyFilters(request, source) {
  if (source.parentId !== null) request = request.eq("parent_id", source.parentId);
  for (const f of source.filters) {
    if (f.op === "==") {
      request = f.value === null ? request.eq(jsonPath(f.field, false), "null") : request.eq(jsonPath(f.field, true), String(f.value));
    } else if (f.op === "array-contains") request = request.contains(jsonPath(f.field, false), JSON.stringify([encode(f.value)]));
    else throw new DataError("invalid-argument", `Filtro no admitido: ${f.op}`);
  }
  for (const o of source.orders) {
    request = request.not(jsonPath(o.field, false), "is", null).order(jsonPath(o.field, false), { ascending: o.dir !== "desc" });
  }
  return request.order("id", { ascending: source.orders.at(-1)?.dir !== "desc" });
}
// Datos personales no públicos (correo, cumpleaños, estado civil): la base solo entrega los que puedes ver.
let privateFields = new Map();
let privateLoad = null;
let privateLoadedAt = 0;
function loadPrivateFields() {
  if (privateLoad && Date.now() - privateLoadedAt < 60000) return privateLoad;
  privateLoadedAt = Date.now();
  privateLoad = (async () => {
    const { data, error } = await supabase.from("user_private").select("user_id,field,value").limit(1000);
    if (error) { privateLoad = null; return; }
    const next = new Map();
    data.forEach((row) => next.set(row.user_id, { ...next.get(row.user_id), [row.field]: row.value }));
    privateFields = next;
  })();
  return privateLoad;
}
function withPrivateFields(uid, data) {
  const own = privateFields.get(uid);
  if (!own) return data;
  const { email, ...profile } = own;
  if (email !== undefined) data.email = email;
  if (Object.keys(profile).length) data.profile = { ...data.profile, ...profile };
  return data;
}
// La lista completa de personas se pide desde muchas vistas: se comparte durante unos segundos.
let peopleCache = null;
let peopleCachedAt = 0;
function forgetPeople() { peopleCache = null; }
function forgetUserData() { forgetPeople(); privateLoad = null; }

const PAGE = 1000;
async function fetchRows(source) {
  await authReady;
  if (source.table === "users") await loadPrivateFields();
  const rows = [];
  for (let from = 0; ; from += PAGE) {
    const count = source.max ? Math.min(PAGE, source.max - from) : PAGE;
    const { data, error } = await applyFilters(supabase.from(source.table).select("id,data,version"), source).range(from, from + count - 1);
    if (error) throw toDataError(error);
    rows.push(...data);
    if (data.length < count || (source.max && rows.length >= source.max)) return rows;
  }
}
async function fetchRow(ref) {
  await authReady;
  if (ref.table === "users") await loadPrivateFields();
  let request = supabase.from(ref.table).select("id,data,version").eq("id", ref.id);
  if (ref.parentId !== null) request = request.eq("parent_id", ref.parentId);
  const { data, error } = await request.maybeSingle();
  if (error) throw toDataError(error);
  return data;
}
export const getDoc = async (ref) => new DocSnapshot(ref, await fetchRow(ref));
export async function getDocs(source) {
  if (source.table !== "users" || source.filters.length || source.orders.length || source.max) return new QuerySnapshot(source, await fetchRows(source));
  if (!peopleCache || Date.now() - peopleCachedAt > 20000) {
    peopleCachedAt = Date.now();
    const load = fetchRows(source);
    peopleCache = load;
    load.catch(() => { if (peopleCache === load) forgetPeople(); });
  }
  return new QuerySnapshot(source, await peopleCache);
}

/* ---------- Escrituras ---------- */
function makeOp(ref, kind, payload) {
  const op = { t: ref.table, id: ref.id, k: kind };
  if (ref.parentId !== null) op.parent = ref.parentId;
  if (kind === "set" || kind === "create") Object.assign(op, splitOps(payload));
  else if (kind === "merge") op.fields = mergeFields(payload);
  else if (kind === "update") op.fields = updateFields(payload);
  return op;
}
async function commit(ops) {
  if (!ops.length) return;
  await authReady;
  const { error } = await supabase.rpc("fs_commit", { ops });
  if (error) throw toDataError(error);
  if (ops.some((op) => op.t === "users")) forgetUserData();
  ops.filter((op) => op.k !== "check").forEach(refreshAfterWrite);
}
export async function addDoc(source, data) {
  const ref = doc(source);
  await commit([makeOp(ref, "create", data)]);
  return ref;
}
export const setDoc = (ref, data, options) => commit([makeOp(ref, options?.merge ? "merge" : "set", data)]);
export const updateDoc = (ref, data) => commit([makeOp(ref, "update", data)]);
export const deleteDoc = (ref) => commit([makeOp(ref, "delete")]);
export function writeBatch() {
  const ops = [];
  const batch = {
    set(ref, data, options) { ops.push(makeOp(ref, options?.merge ? "merge" : "set", data)); return batch; },
    update(ref, data) { ops.push(makeOp(ref, "update", data)); return batch; },
    delete(ref) { ops.push(makeOp(ref, "delete")); return batch; },
    commit: () => commit(ops),
  };
  return batch;
}
// Lee, decide y escribe de forma atómica: si algo cambió entre medias, lo repite desde el principio.
export async function runTransaction(_db, action) {
  for (let attempt = 0; ; attempt++) {
    const reads = new Map();
    const ops = [];
    const result = await action({
      async get(ref) {
        const row = await fetchRow(ref);
        reads.set(ref.path, { ref, ver: row ? row.version : 0 });
        return new DocSnapshot(ref, row);
      },
      set(ref, data, options) { ops.push({ path: ref.path, op: makeOp(ref, options?.merge ? "merge" : "set", data) }); },
      update(ref, data) { ops.push({ path: ref.path, op: makeOp(ref, "update", data) }); },
      delete(ref) { ops.push({ path: ref.path, op: makeOp(ref, "delete") }); },
    });
    if (!ops.length) return result;
    const checks = [...reads.values()].map(({ ref, ver }) => ({ ...makeOp(ref, "check"), ver }));
    try {
      await commit([...checks, ...ops.map((item) => item.op)]);
      return result;
    } catch (error) {
      if (error.code !== "aborted" || attempt >= 5) throw error;
      await new Promise((resolve) => setTimeout(resolve, 60 * 2 ** attempt * (0.5 + Math.random())));
    }
  }
}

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
function safeCall(fn, value) {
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
function refreshAfterWrite(op) {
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
function stopRealtime() {
  listeners.forEach((l) => { l.active = false; clearTimeout(l.timer); });
  listeners.clear();
  if (channel) { const old = channel; channel = null; channelWasJoined = false; supabase.removeChannel(old); }
}
// Al volver a la aplicación o recuperar la red, actualiza las vistas abiertas.
const refreshAll = () => listeners.forEach((l) => scheduleReload(l));
window.addEventListener("online", refreshAll);
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && !channelWasJoined) refreshAll();
});

/* ---------- Cuentas ---------- */
const auth = { currentUser: null };
const authCallbacks = new Set();
let resolveAuth;
let authResolved = false;
const authReady = new Promise((resolve) => { resolveAuth = resolve; });

function toUser(user) {
  if (!user) return null;
  const meta = user.user_metadata || {};
  return {
    uid: user.app_metadata?.legacy_uid || user.id,
    email: user.email || "",
    displayName: meta.name || null,
    photoURL: meta.avatar_url || null,
    emailVerified: Boolean(user.email_confirmed_at),
    getIdToken: async () => (await supabase.auth.getSession()).data.session?.access_token || "",
  };
}
function applySession(session) {
  const next = toUser(session?.user);
  const changed = (auth.currentUser?.uid || null) !== (next?.uid || null);
  if (changed) {
    if (auth.currentUser) stopRealtime();
    forgetUserData();
    privateFields = new Map();
    auth.currentUser = next;
  }
  const first = !authResolved;
  authResolved = true;
  resolveAuth();
  if (first || changed) [...authCallbacks].forEach((entry) => notifyAuth(entry));
}
function notifyAuth(entry) {
  const user = auth.currentUser;
  if (entry.started && entry.last === (user?.uid || null)) return;
  entry.started = true;
  entry.last = user?.uid || null;
  safeCall(entry.fn, user);
}
supabase.auth.onAuthStateChange((event, session) => {
  // Fuera del callback: dentro no se deben hacer otras llamadas a Supabase.
  setTimeout(() => {
    applySession(session);
    if (event === "PASSWORD_RECOVERY") askNewPassword();
  }, 0);
});

export const getAuth = () => auth;
export const isAdmin = async () => (await supabase.rpc("is_admin")).data === true;
export function onAuthStateChanged(_auth, fn) {
  const entry = { fn, started: false, last: null };
  authCallbacks.add(entry);
  if (authResolved) setTimeout(() => { if (authCallbacks.has(entry)) notifyAuth(entry); }, 0);
  return () => authCallbacks.delete(entry);
}

const AUTH_MESSAGES = {
  invalid_credentials: ["auth/wrong-password", "Correo o contraseña incorrectos."],
  user_already_exists: ["auth/email-already-in-use", "Este correo ya está registrado."],
  email_exists: ["auth/email-already-in-use", "Este correo ya está registrado."],
  email_not_confirmed: ["auth/email-not-verified", "Confirma tu correo antes de entrar: abre el enlace que te enviamos."],
  weak_password: ["auth/weak-password", "La contraseña es demasiado débil. Usa al menos 8 caracteres, con letras y números."],
  same_password: ["auth/same-password", "La nueva contraseña debe ser distinta de la anterior."],
  email_address_invalid: ["auth/invalid-email", "El correo no es válido."],
  email_address_not_authorized: ["auth/email-not-authorized", "El servicio de correo de CONECTA aún no puede enviar mensajes a esta dirección."],
  over_email_send_rate_limit: ["auth/too-many-requests", "Se enviaron demasiados correos. Espera un momento e inténtalo de nuevo."],
  over_request_rate_limit: ["auth/too-many-requests", "Demasiados intentos. Espera un momento e inténtalo de nuevo."],
  signup_disabled: ["auth/operation-not-allowed", "El registro está desactivado en este momento."],
};
function toAuthError(error) {
  if (/Database error saving new user/i.test(error?.message || "")) return new DataError("auth/invalid-email", "Solo puedes registrarte con un correo @unicartagena.edu.co.");
  const known = AUTH_MESSAGES[error?.code];
  if (known) return new DataError(known[0], known[1]);
  if (/fetch|network/i.test(error?.message || "")) return new DataError("auth/network-request-failed", "No hay conexión. Inténtalo de nuevo.");
  return new DataError(`auth/${error?.code || "unknown"}`, error?.message || "No se pudo completar la operación.");
}
const appUrl = () => window.location.origin + window.location.pathname;

// Límite de acceso: 5 intentos y 30 segundos de espera. La base de datos lo aplica por cuenta
// (aunque se cambie de navegador) y este dispositivo lo aplica aunque se pruebe con correos distintos.
const MAX_LOGIN_ATTEMPTS = 5;
const LOGIN_WAIT_SECONDS = 30;
const LOGIN_GUARD_KEY = "conecta-login-guard";
function readLoginGuard() {
  try {
    const saved = JSON.parse(localStorage.getItem(LOGIN_GUARD_KEY)) || {};
    const until = Math.min(Number(saved.until) || 0, Date.now() + LOGIN_WAIT_SECONDS * 1000);
    return { fails: Number(saved.fails) || 0, until };
  } catch { return { fails: 0, until: 0 }; }
}
function saveLoginGuard(guard) {
  try { localStorage.setItem(LOGIN_GUARD_KEY, JSON.stringify(guard)); } catch { /* almacenamiento bloqueado */ }
}
export const getLoginWait = () => Math.max(0, Math.ceil((readLoginGuard().until - Date.now()) / 1000));
function lockedError(seconds) {
  saveLoginGuard({ fails: 0, until: Date.now() + seconds * 1000 });
  const error = new DataError("auth/too-many-requests", `Demasiados intentos fallidos. Espera ${seconds} segundos.`);
  error.wait = seconds;
  return error;
}

export async function signInWithEmailAndPassword(_auth, email, password) {
  if (getLoginWait() > 0) throw lockedError(getLoginWait());
  const gate = await supabase.rpc("login_gate", { p_email: email });
  if (gate.error) throw toDataError(gate.error);
  if (!gate.data.allowed) throw lockedError(gate.data.wait);
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    const failure = toAuthError(error);
    if (failure.code !== "auth/wrong-password") throw failure;
    const fails = readLoginGuard().fails + 1;
    const remaining = Math.min(gate.data.remaining, MAX_LOGIN_ATTEMPTS - fails);
    if (remaining <= 0) throw lockedError(LOGIN_WAIT_SECONDS);
    saveLoginGuard({ fails, until: 0 });
    failure.remaining = remaining;
    throw failure;
  }
  saveLoginGuard({ fails: 0, until: 0 });
  supabase.rpc("login_ok").then(() => {}, () => {});
  applySession(data.session);
  return { user: auth.currentUser };
}
export async function createUserWithEmailAndPassword(_auth, email, password) {
  const { data, error } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: appUrl() } });
  if (error) throw toAuthError(error);
  if (data.user && data.user.identities?.length === 0) throw toAuthError({ code: "user_already_exists" });
  if (!data.session) throw new DataError("auth/confirm-email", "¡Cuenta creada! Te enviamos un correo: ábrelo para confirmar tu cuenta y luego inicia sesión.");
  applySession(data.session);
  return { user: auth.currentUser };
}
export async function signOut() {
  const { error } = await supabase.auth.signOut({ scope: "local" });
  if (error) throw toAuthError(error);
  applySession(null);
}
export async function sendPasswordResetEmail(_auth, email) {
  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: appUrl() });
  if (error) throw toAuthError(error);
}
// Ventana para elegir la contraseña nueva al volver desde el enlace del correo.
function askNewPassword() {
  if (document.getElementById("newPasswordDialog")) return;
  const dialog = document.createElement("dialog");
  dialog.id = "newPasswordDialog";
  dialog.style.cssText = "border:0;border-radius:18px;padding:24px;max-width:min(92vw,360px);box-shadow:0 20px 60px rgba(0,0,0,.35);font-family:system-ui,sans-serif;color:#0f172a;background:#fff";
  dialog.innerHTML = `<form style="display:grid;gap:12px"><strong style="font-size:18px">Elige tu nueva contraseña</strong>
    <input type="password" autocomplete="new-password" minlength="8" required aria-label="Nueva contraseña" placeholder="Mínimo 8 caracteres" style="padding:12px;border:1px solid #cbd5e1;border-radius:10px;font-size:16px;color:#0f172a;background:#fff">
    <p role="alert" style="margin:0;color:#b91c1c;font-size:14px"></p>
    <button type="submit" style="padding:12px;border:0;border-radius:10px;background:#2176ff;color:#fff;font-weight:600;cursor:pointer">Guardar contraseña</button></form>`;
  dialog.querySelector("form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const { error } = await supabase.auth.updateUser({ password: dialog.querySelector("input").value });
    if (error) { dialog.querySelector("p").textContent = toAuthError(error).message; return; }
    dialog.close();
    dialog.remove();
    alert("Contraseña actualizada.");
  });
  document.body.appendChild(dialog);
  dialog.showModal();
}
