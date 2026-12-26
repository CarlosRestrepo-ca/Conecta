// Convierte cuentas y documentos de Firebase al formato de CONECTA en Supabase. No se conecta a nada.

export const ROOT = {
  users: "users",
  posts: "posts",
  chatSettings: "chat_settings",
  birthdayLetters: "birthday_letters",
  notifications: "notifications",
  notificationReadState: "notification_read_state",
  stories: "stories",
  campusGroups: "campus_groups",
  campusEvents: "campus_events",
  polls: "polls",
  cipas: "cipas",
  userReports: "user_reports",
};
export const SUB = {
  "posts/comments": ["post_comments", "posts"],
  "chats/messages": ["chat_messages", null],
  "stories/views": ["story_views", "stories"],
  "campusGroups/messages": ["campus_group_messages", "campusGroups"],
  "polls/votes": ["poll_votes", "polls"],
};
// Se descartan a propósito: indicador de "Escribiendo…" y avisos push antiguos.
export const IGNORED = new Set(["chats", "chats/typing"]);
const DROPPED_USER_FIELDS = ["fcmToken", "fcmTokens", "pushTokens"];
const PATTERNS = {
  signerKey: /base64_signer_key\s*[:=]\s*"?([A-Za-z0-9+/=_-]+)/,
  saltSeparator: /base64_salt_separator\s*[:=]\s*"?([A-Za-z0-9+/=_-]+)/,
  rounds: /rounds\s*[:=]\s*"?(\d+)/,
  memCost: /mem_cost\s*[:=]\s*"?(\d+)/,
};

export const base64 = (text) => Buffer.from(String(text), "base64").toString("base64");

export function readHashParams(text) {
  const params = Object.fromEntries(
    Object.entries(PATTERNS).map(([key, rule]) => [key, rule.exec(text)?.[1]]),
  );
  const missing = Object.keys(params).filter((key) => !params[key]);
  if (missing.length) throw new Error(`En parametros.txt faltan datos: ${missing.join(", ")}.`);
  return params;
}

export function toAccount(user, params) {
  const iso = (value) => (value ? new Date(value).toISOString() : null);
  const redacted = user.passwordHash && Buffer.from(user.passwordHash, "base64").toString() === "REDACTED";
  if (redacted) throw new Error("La clave de Firebase no tiene permiso para leer las contraseñas cifradas.");
  const { memCost, rounds, saltSeparator, signerKey } = params;
  return {
    uid: user.uid,
    email: user.email || "",
    password: user.passwordHash
      ? `$fbscrypt$v=1,n=${memCost},r=${rounds},p=1,ss=${base64(saltSeparator)},sk=${base64(signerKey)}$${base64(user.passwordSalt)}$${base64(user.passwordHash)}`
      : "",
    disabled: Boolean(user.disabled),
    created_at: iso(user.metadata?.creationTime),
    last_sign_in_at: iso(user.metadata?.lastSignInTime),
  };
}

export function toJson(value) {
  if (value === undefined) return null;
  if (value === null || typeof value !== "object")
    return typeof value === "string" ? value.replaceAll("\u0000", "") : value;
  if (value instanceof Date) return { __ts: value.getTime() };
  if (typeof value.toMillis === "function") return { __ts: value.toMillis() };
  if (Array.isArray(value)) return value.map(toJson);
  if (Buffer.isBuffer(value) || value instanceof Uint8Array) return Buffer.from(value).toString("base64");
  if (typeof value.path === "string" && typeof value.get === "function") return value.path;
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, toJson(item)]));
}

// path: "posts/abc" o "posts/abc/comments/def". Devuelve a qué tabla va, o null si no se migra.
export function toRow(path, data, createdAt) {
  const parts = path.split("/");
  const isSub = parts.length === 4;
  const kind = isSub ? `${parts[0]}/${parts[2]}` : parts[0];
  const table = isSub ? SUB[kind]?.[0] : parts.length === 2 ? ROOT[kind] : null;
  if (!table) return null;
  const json = toJson(data);
  if (table === "users") DROPPED_USER_FIELDS.forEach((field) => delete json[field]);
  const row = { id: parts.at(-1), data: json, created_at: (createdAt || new Date()).toISOString() };
  if (isSub) row.parent_id = parts[1];
  return { table, row };
}

// Ajusta los datos para que cumplan las reglas nuevas. Devuelve avisos de lo que se descarta.
export function prepare(tables, now = Date.now()) {
  const notes = [];
  const byId = new Map((tables.users || []).map((row) => [row.id, row.data]));
  // Una solicitud recibida debe constar también en quien la envió; si no, no se podría aceptar.
  for (const [id, data] of byId) {
    for (const sender of data.friendRequests || []) {
      const from = byId.get(sender);
      if (from && !(from.sentFriendRequests || []).includes(id))
        from.sentFriendRequests = [...(from.sentFriendRequests || []), id];
    }
  }
  const expired = (tables.stories || []).filter((row) => (row.data.expiresAt?.__ts || 0) <= now);
  if (expired.length) {
    tables.stories = tables.stories.filter((row) => !expired.includes(row));
    notes.push(`${expired.length} historias caducadas no se pasan.`);
  }
  for (const [table, parent] of Object.values(SUB)) {
    if (!parent || !tables[table]) continue;
    const parents = new Set((tables[ROOT[parent]] || []).map((row) => row.id));
    const kept = tables[table].filter((row) => parents.has(row.parent_id));
    const lost = tables[table].length - kept.length;
    if (lost && table !== "story_views")
      notes.push(`${lost} registros de ${table} pertenecen a algo ya eliminado y no se pasan.`);
    tables[table] = kept;
  }
  return notes;
}
