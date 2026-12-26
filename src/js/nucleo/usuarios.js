// Consulta el nombre visible de una persona.
import { db, doc, getDoc } from "./supabase/index.js";

// Get username helper and profile name (used in users list and elsewhere)
export async function getUserName(uid) {
  try {
    const userDoc = await getDoc(doc(db, "users", uid));
    if (!userDoc.exists()) return "Desconocido";
    const userData = userDoc.data();
    const pn = userData.profile?.name?.trim();
    if (pn && pn !== "") return pn;
    return userData.username || "Desconocido";
  } catch {
    return "Desconocido";
  }
}
