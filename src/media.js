// Subida de imágenes, videos y audios: valida el archivo antes de enviarlo y usa la configuración central.
import config from "./config.js";
import { getAuth } from "./supabase-client.js";

const MB = 1024 * 1024;
const RULES = {
  image: { max: 15 * MB, types: ["image/jpeg", "image/png", "image/webp", "image/gif", "image/avif", "image/heic", "image/heif"], error: "Usa una imagen JPG, PNG, WebP, GIF o HEIC de máximo 15 MB." },
  video: { max: 100 * MB, types: ["video/mp4", "video/webm", "video/quicktime", "video/ogg", "video/3gpp", "video/x-matroska"], error: "Usa un video MP4, WebM o MOV de máximo 100 MB." },
  audio: { max: 15 * MB, types: ["audio/webm", "audio/ogg", "audio/mp4", "audio/mpeg", "audio/aac", "audio/wav", "audio/x-m4a", "video/webm"], error: "La nota de voz no es válida o supera los 15 MB." },
};

// kind: "image", "video" o "audio". Devuelve la respuesta del servicio, con secure_url ya comprobada.
export async function uploadMedia(file, kind) {
  if (!getAuth().currentUser) throw new Error("Debes iniciar sesión para subir archivos.");
  const rule = RULES[kind];
  const type = String(file?.type || "").split(";")[0].toLowerCase();
  if (!rule || !file?.size || file.size > rule.max || !rule.types.includes(type)) throw new Error(rule?.error || "Archivo no admitido.");
  const form = new FormData();
  form.append("file", file);
  form.append("upload_preset", config.cloudinaryPreset);
  const response = await fetch(`https://api.cloudinary.com/v1_1/${config.cloudinaryCloud}/${kind === "image" ? "image" : "video"}/upload`, { method: "POST", body: form });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || !String(data.secure_url || "").startsWith("https://")) throw new Error(data.error?.message || "No se pudo subir el archivo.");
  return data;
}
