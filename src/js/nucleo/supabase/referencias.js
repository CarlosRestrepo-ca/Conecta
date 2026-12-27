// Construye referencias a tablas, documentos y consultas (collection, doc, query, where…).
import { DataError } from "./errores.js";

const TABLES = {
  users: "users", posts: "posts", chatSettings: "chat_settings", birthdayLetters: "birthday_letters",
  notifications: "notifications", notificationReadState: "notification_read_state", stories: "stories",
  campusGroups: "campus_groups", campusEvents: "campus_events", polls: "polls", cipas: "cipas", userReports: "user_reports",
  "posts/comments": "post_comments", "chats/messages": "chat_messages", "chats/typing": "chat_typing",
  "stories/views": "story_views", "campusGroups/messages": "campus_group_messages", "polls/votes": "poll_votes",
};
/* ---------- Referencias ---------- */
export const db = { type: "db" };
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
// Cada cuánto se consulta una lista cuyos cambios no llegan (o no todos) en vivo.
export const refreshEvery = (ms) => ({ kind: "every", ms });
export function query(source, ...parts) {
  const next = { ...source, type: "query", filters: [...source.filters], orders: [...source.orders] };
  for (const part of parts) {
    if (part.kind === "where") next.filters.push(part);
    else if (part.kind === "order") next.orders.push(part);
    else if (part.kind === "limit") next.max = part.n;
    else if (part.kind === "every") next.every = part.ms;
  }
  return next;
}

