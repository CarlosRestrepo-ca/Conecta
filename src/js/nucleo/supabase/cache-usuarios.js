// Guarda por unos segundos la lista de personas y los datos privados que se pueden ver.
import { supabase } from "./cliente.js";

// Datos personales no públicos (correo, cumpleaños, estado civil): la base solo entrega los que puedes ver.
let privateFields = new Map();
let privateLoad = null;
let privateLoadedAt = 0;
export function loadPrivateFields() {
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

export function withPrivateFields(uid, data) {
  const own = privateFields.get(uid);
  if (!own) return data;
  const { email, ...profile } = own;
  if (email !== undefined) data.email = email;
  if (Object.keys(profile).length) data.profile = { ...data.profile, ...profile };
  return data;
}

export const cacheUsuariosState = {
// La lista completa de personas se pide desde muchas vistas: se comparte durante unos segundos.
  peopleCache: null,
  peopleCachedAt: 0,
};

export function forgetPeople() { cacheUsuariosState.peopleCache = null; }

export function forgetUserData() { forgetPeople(); privateLoad = null; }

export function clearUserData() { forgetUserData(); privateFields = new Map(); }

