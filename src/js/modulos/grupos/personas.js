// Personas disponibles, tutores y color de cada integrante.
import { collection, db, doc, getDoc, getDocs } from "../../nucleo/supabase/index.js";
import { displayName } from "../comunidad/comun.js";

export const personasState = {
  groupUsersCache: null,
};

export function groupColor(uid) {
  let hash = 0;
  for (const character of String(uid || "")) hash = (hash * 31 + character.charCodeAt(0)) >>> 0;
  return `hsl(${hash % 360} 72% 42%)`;
}

export async function getGroupUsers() {
  if (personasState.groupUsersCache) return personasState.groupUsersCache;
  const snap = await getDocs(collection(db, "users"));
  personasState.groupUsersCache = snap.docs.map((item) => {
    const data = item.data();
    return {
      uid: item.id,
      name: displayName(data),
      username: data.username || "",
      career: data.profile?.career || data.career || "",
      semester: data.profile?.semester || data.semester || "",
    };
  });
  return personasState.groupUsersCache;
}

// Devuelve los IDs de los integrantes del grupo que son tutores verificados (users.tutorVerified).
export async function findVerifiedTutorIds(memberIds) {
  const snaps = await Promise.all(memberIds.map((uid) => getDoc(doc(db, "users", uid)).catch(() => null)));
  return memberIds.filter(
    (uid, index) => snaps[index]?.exists() && snaps[index].data().tutorVerified === true,
  );
}
