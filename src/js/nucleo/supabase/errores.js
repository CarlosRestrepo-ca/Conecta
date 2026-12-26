// Convierte los errores de la base de datos en mensajes claros para las personas.

export class DataError extends Error {
  constructor(code, message) { super(message); this.name = "DataError"; this.code = code; }
}

export function toDataError(error) {
  const code = error?.code;
  if (code === "42501") {
    const own = error.message && !/row-level security|permission denied/i.test(error.message);
    return new DataError("permission-denied", own ? error.message : "No tienes permiso para hacer esto.");
  }
  if (code === "40001" || code === "23505") return new DataError("aborted", "Los datos cambiaron. Inténtalo de nuevo.");
  if (code === "PT429") return new DataError("resource-exhausted", error.message);
  if (code === "23514") return new DataError("invalid-argument", "El contenido es demasiado largo.");
  if (code === "P0002") return new DataError("not-found", "El elemento ya no existe.");
  if (/fetch|network/i.test(error?.message || "")) return new DataError("unavailable", "No hay conexión. Inténtalo de nuevo.");
  return new DataError(code || "unknown", error?.message || "Error de base de datos.");
}

