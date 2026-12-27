// Fechas cortas: "Hace 5 min", "Ayer" o "2 de octubre".
const idioma = () => (document.documentElement.lang === "en" ? "en" : "es-CO");

export function fechaCorta(fecha) {
  if (!fecha) return "";
  const ingles = idioma() === "en";
  const minutos = Math.floor((Date.now() - fecha.getTime()) / 60000);
  if (minutos < 1) return ingles ? "Just now" : "Ahora";
  if (minutos < 60) return ingles ? `${minutos} min ago` : `Hace ${minutos} min`;
  const horas = Math.floor(minutos / 60);
  if (horas < 24) return ingles ? `${horas} h ago` : `Hace ${horas} h`;
  const dias = Math.round(
    (new Date().setHours(0, 0, 0, 0) - new Date(fecha).setHours(0, 0, 0, 0)) / 86400000,
  );
  if (dias === 1) return ingles ? "Yesterday" : "Ayer";
  const opciones = { day: "numeric", month: "long" };
  if (fecha.getFullYear() !== new Date().getFullYear()) opciones.year = "numeric";
  return fecha.toLocaleDateString(idioma(), opciones);
}

export const fechaCompleta = (fecha) =>
  fecha ? fecha.toLocaleString(idioma(), { dateStyle: "long", timeStyle: "short" }) : "";

// Fecha guardada como AAAA-MM-DD: "5 de mayo de 2003".
export function fechaDeTexto(texto) {
  const partes = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(texto || "").trim());
  if (!partes) return String(texto || "");
  return new Date(Date.UTC(partes[1], partes[2] - 1, partes[3])).toLocaleDateString(idioma(), {
    dateStyle: "long",
    timeZone: "UTC",
  });
}
