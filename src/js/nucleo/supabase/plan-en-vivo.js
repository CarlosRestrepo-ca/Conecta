// Decide qué cambios necesita recibir esta persona, para no escuchar los de toda la universidad.
// Realtime admite hasta 100 valores por filtro.
const MAX_VALUES = 100;
// En estas tablas llegan al instante las altas y bajas; de las modificaciones (reacciones, vistas) solo las propias.
// El resto se pone al día con las consultas periódicas.
const OWN_UPDATES_ONLY = new Set(["posts", "stories"]);
const SAFE_ID = /^[\w-]+$/;

// Las listas de personas no se escuchan: se actualizan cada cierto tiempo.
export const isPeriodicOnly = (source) => source.table === "users" && source.type !== "document";

// Lo que cubre a una escucha: un documento ("i:"), un grupo de documentos ("p:") o la tabla entera ("*").
export function tokenOf(source) {
  if (isPeriodicOnly(source)) return null;
  if (source.parentId !== null) return `${source.table}|p:${source.parentId}`;
  return source.type === "document" ? `${source.table}|i:${source.id}` : `${source.table}|*`;
}

export function tokensOf(listeners) {
  const tokens = new Set();
  listeners.forEach((l) => {
    const token = tokenOf(l.source);
    if (token) tokens.add(token);
    if (OWN_UPDATES_ONLY.has(l.source.table) && l.source.filters?.length) l.rows.forEach((row) => tokens.add(`${l.source.table}|i:${row.id}`));
  });
  return tokens;
}

// Convierte lo necesario en los filtros que se le piden a Realtime.
export function bindingsOf(tokens) {
  const tables = new Map();
  tokens.forEach((token) => {
    const [table, rest] = [token.slice(0, token.indexOf("|")), token.slice(token.indexOf("|") + 1)];
    if (!tables.has(table)) tables.set(table, { all: false, id: [], parent_id: [] });
    const entry = tables.get(table);
    if (rest === "*") entry.all = true;
    else entry[rest[0] === "i" ? "id" : "parent_id"].push(rest.slice(2));
  });
  const bindings = [];
  const add = (table, event, column, values) => {
    if (!column || !values.every((value) => SAFE_ID.test(value))) { bindings.push({ event, table }); return; }
    for (let i = 0; i < values.length; i += MAX_VALUES)
      bindings.push({ event, table, filter: `${column}=in.(${values.slice(i, i + MAX_VALUES).join(",")})` });
  };
  tables.forEach((entry, table) => {
    if (entry.all && !OWN_UPDATES_ONLY.has(table)) { add(table, "*"); return; }
    if (entry.all) {
      add(table, "INSERT");
      add(table, "DELETE");
    }
    if (entry.id.length) add(table, entry.all ? "UPDATE" : "*", "id", entry.id);
    if (entry.parent_id.length) add(table, "*", "parent_id", entry.parent_id);
  });
  return bindings.map((binding) => ({ schema: "public", ...binding }));
}
