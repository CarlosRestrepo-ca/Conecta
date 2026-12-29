// Búsqueda de personas, tutores y color de cada integrante.
import { getPeople, searchPeople } from "../../nucleo/supabase/index.js";
import { displayName } from "../comunidad/comun.js";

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

const toMember = (person) => {
  const data = person.data();
  return { uid: person.id, name: displayName(data), username: data.username || "" };
};

export const findMembers = async (term, max = 12) => (await searchPeople(term, { max })).map(toMember);

// Devuelve los IDs de los integrantes del grupo que son tutores verificados (users.tutorVerified).
// Si la consulta falla se avisa con un error, para no confundirlo con un grupo sin tutores.
export async function findVerifiedTutorIds(memberIds) {
  const people = await getPeople(memberIds);
  return memberIds.filter((uid) => people.get(uid)?.data().tutorVerified === true);
}
