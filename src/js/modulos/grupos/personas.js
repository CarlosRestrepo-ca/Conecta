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

// Colores de los círculos: todos contrastan con las iniciales en blanco.
const AVATAR_COLORS = [
  "#1d6bf0",
  "#6d3fd1",
  "#0f766e",
  "#b4235f",
  "#b45309",
  "#15803d",
  "#0e7490",
  "#9333a8",
];
export function avatarColor(id) {
  let hash = 0;
  for (const character of String(id || "")) hash = (hash * 31 + character.charCodeAt(0)) >>> 0;
  return AVATAR_COLORS[((hash ^ (hash >>> 11)) >>> 0) % AVATAR_COLORS.length];
}

// Una o dos iniciales para los círculos sin foto.
export function initialsOf(name) {
  const words = String(name || "")
    .trim()
    .split(/[\s-]+/)
    .filter((word) => /[\p{L}\p{N}]/u.test(word));
  const letters = words.slice(0, 2).map((word) => [...word][0]);
  return letters.join("").toLocaleUpperCase("es") || "?";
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
