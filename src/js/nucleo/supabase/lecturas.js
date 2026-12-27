// Lee documentos y consultas de la base de datos.
import { authReady } from "./sesion.js";
import { loadPrivateFields, withPrivateFields } from "./cache-usuarios.js";
import { doc } from "./referencias.js";
import { decode, encode } from "./valores.js";
import { DataError, toDataError } from "./errores.js";
import { supabase } from "./cliente.js";

/* ---------- Lecturas ---------- */
export class DocSnapshot {
  constructor(ref, row) { this.ref = ref; this.id = ref.id; this._row = row || null; this.metadata = { hasPendingWrites: false, fromCache: false }; }
  exists() { return this._row !== null; }
  data() {
    if (!this._row) return undefined;
    const data = decode(this._row.data);
    return this.ref.table === "users" ? withPrivateFields(this.id, data) : data;
  }
  get(path) { return path.split(".").reduce((v, k) => v?.[k], this.data()); }
}

export class QuerySnapshot {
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

export const refOf = (source, row) => doc({ type: "collection", segments: source.segments }, row.id);
const jsonPath = (field, asText) => {
  const parts = field.split(".");
  const last = parts.pop();
  return `${["data", ...parts].join("->")}${asText ? "->>" : "->"}${last}`;
};
export function applyFilters(request, source) {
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

const PAGE = 1000;
export async function fetchRows(source) {
  await authReady;
  const rows = [];
  for (let from = 0; ; from += PAGE) {
    const count = source.max ? Math.min(PAGE, source.max - from) : PAGE;
    const { data, error } = await applyFilters(supabase.from(source.table).select("id,data,version"), source).range(from, from + count - 1);
    if (error) throw toDataError(error);
    rows.push(...data);
    if (data.length < count || (source.max && rows.length >= source.max)) break;
  }
  if (source.table === "users") await loadPrivateFields(rows.map((row) => row.id));
  return rows;
}

// Documentos concretos de una colección, en grupos para no alargar demasiado la petición.
export async function fetchByIds(source, ids) {
  await authReady;
  if (source.table === "users") await loadPrivateFields(ids);
  const found = new Map();
  for (let i = 0; i < ids.length; i += 100) {
    let request = supabase.from(source.table).select("id,data,version").in("id", ids.slice(i, i + 100));
    if (source.parentId !== null) request = request.eq("parent_id", source.parentId);
    const { data, error } = await request;
    if (error) throw toDataError(error);
    data.forEach((row) => found.set(row.id, row));
  }
  return found;
}

export async function fetchRow(ref) {
  await authReady;
  if (ref.table === "users") await loadPrivateFields([ref.id]);
  let request = supabase.from(ref.table).select("id,data,version").eq("id", ref.id);
  if (ref.parentId !== null) request = request.eq("parent_id", ref.parentId);
  const { data, error } = await request.maybeSingle();
  if (error) throw toDataError(error);
  return data;
}

export const getDoc = async (ref) => new DocSnapshot(ref, await fetchRow(ref));
export const getDocs = async (source) => new QuerySnapshot(source, await fetchRows(source));
