// Funciones de texto y fechas sin estado, reutilizables en cualquier módulo.

export function normalizeSearchText(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

// Normaliza el término de búsqueda de usuarios: ignora tildes, mayúsculas y el prefijo @.
export function normalizeUserSearch(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase()
    .trim()
    .replace(/^@+/, "");
}

// Convierte una marca de tiempo de Supabase (o una fecha) en texto legible.
export function formatReadTimestamp(timestamp) {
  if (!timestamp) return "";
  const d = timestamp.toDate ? timestamp.toDate() : timestamp;
  return d.toLocaleString();
}
