// Guarda por unos segundos los datos privados que se pueden ver y las personas ya consultadas.
import { supabase } from "./cliente.js";

const TTL_MS = 60000;
const CHUNK = 100;
const PAGE = 1000;
// Datos personales no públicos (correo, cumpleaños, estado civil): la base solo entrega los que puedes ver.
let privateFields = new Map();
let privateAt = new Map();
let generation = 0;

function keep(rows, ids) {
  const next = new Map(ids.map((id) => [id, {}]));
  rows.forEach((row) => next.set(row.user_id, { ...next.get(row.user_id), [row.field]: row.value }));
  next.forEach((fields, id) => privateFields.set(id, fields));
}

// Solo se piden los datos de las personas que se van a mostrar.
export async function loadPrivateFields(ids) {
  const now = Date.now();
  const missing = [...new Set(ids)].filter((id) => now - (privateAt.get(id)?.at || 0) >= TTL_MS);
  for (let i = 0; i < missing.length; i += CHUNK) {
    const part = missing.slice(i, i + CHUNK);
    const mine = generation;
    const load = (async () => {
      const rows = [];
      for (let from = 0; ; from += PAGE) {
        const { data, error } = await supabase.from("user_private").select("user_id,field,value").in("user_id", part)
          .order("user_id").order("field").range(from, from + PAGE - 1);
        if (error) { part.forEach((id) => privateAt.delete(id)); return; }
        rows.push(...data);
        if (data.length < PAGE) break;
      }
      if (mine === generation) keep(rows, part);
    })();
    part.forEach((id) => privateAt.set(id, { at: now, load }));
  }
  await Promise.all([...new Set(ids.map((id) => privateAt.get(id)?.load))]);
}

export function withPrivateFields(uid, data) {
  const own = privateFields.get(uid);
  if (!own) return data;
  const { email, ...profile } = own;
  if (email !== undefined) data.email = email;
  if (Object.keys(profile).length) data.profile = { ...data.profile, ...profile };
  return data;
}

// Personas consultadas hace poco: nombres y fotos se repiten mucho entre publicaciones, comentarios y chats.
const people = new Map();
export const rememberPerson = (id, load) => people.set(id, { at: Date.now(), load });
export function recallPerson(id) {
  const saved = people.get(id);
  return saved && Date.now() - saved.at < TTL_MS * 2 ? saved.load : null;
}

export function forgetUserData(id) {
  if (id) { people.delete(id); privateAt.delete(id); return; }
  people.clear();
  privateAt = new Map();
}

export function clearUserData() {
  generation++;
  forgetUserData();
  privateFields = new Map();
}
