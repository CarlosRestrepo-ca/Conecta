// Pone al día las vistas descargando solo lo que cambió (compara versiones en lugar de bajar todo).
import { applyFilters, fetchByIds } from "./lecturas.js";
import { supabase } from "./cliente.js";
import { toDataError } from "./errores.js";

const PAGE = 1000;
const CHUNK = 100;
const chunks = (list) => Array.from({ length: Math.ceil(list.length / CHUNK) }, (_, i) => list.slice(i * CHUNK, (i + 1) * CHUNK));

async function readAll(build) {
  const rows = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await build().range(from, from + PAGE - 1);
    if (error) throw toDataError(error);
    rows.push(...data);
    if (data.length < PAGE) return rows;
  }
}

// Las escuchas parecidas se consultan juntas: una sola petición para todos los chats, por ejemplo.
function groupKey(l) {
  const { source } = l;
  if (l.isDoc) return `d|${source.table}|${source.parentId ?? ""}`;
  if (source.parentId !== null && !source.max && !source.orders.length && source.filters.every((f) => f.op === "==" && f.value !== null)) return `p|${source.table}|${source.filters.map((f) => `${f.field}${f.op}`).join()}`;
  return null;
}

async function versionsOfDocs(group) {
  const { table, parentId } = group[0].source;
  const found = new Map();
  for (const ids of chunks([...new Set(group.map((l) => l.source.id))])) {
    let request = supabase.from(table).select("id,version").in("id", ids);
    if (parentId !== null) request = request.eq("parent_id", parentId);
    const { data, error } = await request;
    if (error) throw toDataError(error);
    data.forEach((row) => found.set(row.id, row));
  }
  return group.map((l) => [l, found.has(l.source.id) ? [found.get(l.source.id)] : []]);
}

async function versionsOfParents(group) {
  const { table, filters } = group[0].source;
  // Los filtros iguales los aplica la base de datos; los que varían entre escuchas se revisan aquí.
  const shared = filters.filter((f, i) => group.every((l) => l.source.filters[i].value === f.value));
  const varied = filters.filter((f) => !shared.includes(f));
  const columns = ["id", "version", "parent_id", ...varied.map((f, i) => `f${i}:data->>${f.field}`)].join(",");
  const byParent = new Map();
  for (const parents of chunks([...new Set(group.map((l) => l.source.parentId))])) {
    const rows = await readAll(() => {
      let request = supabase.from(table).select(columns).in("parent_id", parents);
      shared.forEach((f) => { request = request.eq(`data->>${f.field}`, String(f.value)); });
      return request.order("parent_id").order("id");
    });
    rows.forEach((row) => byParent.set(row.parent_id, [...(byParent.get(row.parent_id) || []), row]));
  }
  return group.map((l) => [l, (byParent.get(l.source.parentId) || []).filter((row) =>
    varied.every((f, i) => row[`f${i}`] === String(l.source.filters[filters.indexOf(f)].value)))]);
}

async function versionsOfOne(l) {
  const { source } = l;
  const request = () => applyFilters(supabase.from(source.table).select("id,version"), source);
  if (!source.max) return [l, await readAll(request)];
  const { data, error } = await request().limit(source.max);
  if (error) throw toDataError(error);
  return [l, data];
}

// Devuelve a cada escucha sus filas al día. `emit` decide si hay algo nuevo que mostrar.
export async function refreshListeners(listeners, emit) {
  const groups = new Map();
  const singles = [];
  listeners.forEach((l) => {
    const key = groupKey(l);
    if (key) groups.set(key, [...(groups.get(key) || []), l]);
    else singles.push([l]);
  });
  const work = [...groups.values(), ...singles].map(async (group) => {
    let results;
    const before = new Map(group.map((l) => [l, l.rows]));
    if (group[0].isDoc) results = await versionsOfDocs(group);
    else if (groupKey(group[0])) results = await versionsOfParents(group);
    else results = [await versionsOfOne(group[0])];
    await Promise.all(results.map(async ([l, versions]) => {
      const known = new Map(l.rows.map((row) => [row.id, row]));
      const stale = versions.filter((row) => (known.get(row.id)?.version ?? -1) < row.version).map((row) => row.id);
      if (!stale.length && versions.length === l.rows.length) return;
      const fresh = stale.length ? await fetchByIds(l.source, stale) : new Map();
      const rows = versions.map(({ id }) => fresh.get(id) || known.get(id)).filter(Boolean);
      // Si algo llegó en vivo durante la consulta, este resultado ya quedó viejo.
      emit(l, rows, l.rows !== before.get(l));
    }));
  });
  const outcomes = await Promise.allSettled(work);
  const failed = outcomes.find((item) => item.status === "rejected");
  if (failed) throw failed.reason;
}
