// Documentos PDF y Word de los chats (grupos, CIPAS y privados): elegir, subir, mostrar, descargar y borrar.
import { auth, supabase } from "../../nucleo/supabase/index.js";

const BUCKET = "archivos-chats";
export const MAX_FILE_MB = 10;
const TYPES = {
  pdf: { mime: "application/pdf", label: "PDF", signature: [0x25, 0x50, 0x44, 0x46] },
  docx: {
    mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    label: "Word",
    signature: [0x50, 0x4b, 0x03, 0x04],
  },
};
const extensionOf = (name) =>
  String(name || "")
    .split(".")
    .pop()
    .toLowerCase();
const cleanName = (name) =>
  String(name || "documento")
    .replace(/[\\/:*?"<>|\p{Cc}]/gu, "_")
    .trim()
    .slice(-120) || "documento";
export const formatSize = (bytes) =>
  bytes >= 1024 * 1024
    ? `${(bytes / 1024 / 1024).toFixed(1)} MB`
    : `${Math.max(1, Math.round(bytes / 1024))} KB`;

// Devuelve el motivo por el que no se admite el archivo, o "" si es válido.
export async function checkFile(file) {
  const type = TYPES[extensionOf(file?.name)];
  if (!type) return "Solo se pueden enviar archivos PDF o Word (.docx).";
  if (!file.size) return "El archivo está vacío.";
  if (file.size > MAX_FILE_MB * 1024 * 1024)
    return `El archivo pesa ${formatSize(file.size)}. El máximo es ${MAX_FILE_MB} MB.`;
  // Los primeros bytes confirman que el contenido corresponde a la extensión.
  const start = new Uint8Array(await file.slice(0, 1024).arrayBuffer());
  const found =
    type.label === "PDF"
      ? new TextDecoder("latin1").decode(start).includes("%PDF")
      : type.signature.every((byte, index) => start[index] === byte);
  return found ? "" : "El archivo está dañado o no es un PDF o Word válido.";
}

export async function uploadChatFile(file, chatId) {
  const problem = await checkFile(file);
  if (problem) throw new Error(problem);
  const extension = extensionOf(file.name);
  const path = `${chatId}/${auth.currentUser.uid}/${crypto.randomUUID()}.${extension}`;
  const { error } = await supabase.storage
    .from(BUCKET)
    .upload(path, file, { contentType: TYPES[extension].mime, cacheControl: "3600" });
  if (error) throw new Error("No se pudo subir el archivo. Revisa tu conexión e inténtalo de nuevo.");
  return { filePath: path, fileName: cleanName(file.name), fileSize: file.size };
}

export async function removeChatFiles(...paths) {
  const found = paths.filter(Boolean);
  if (!found.length) return;
  const { error } = await supabase.storage.from(BUCKET).remove(found);
  if (error) console.warn("No se pudo borrar el archivo:", error.message);
}

// El enlace de descarga dura poco y solo lo obtiene quien puede ver el mensaje.
async function downloadGroupFile(data, button) {
  button.disabled = true;
  try {
    const { data: signed, error } = await supabase.storage
      .from(BUCKET)
      .createSignedUrl(data.filePath, 120, { download: data.fileName || true });
    if (error) throw error;
    const link = document.createElement("a");
    link.href = signed.signedUrl;
    link.download = data.fileName || "";
    link.rel = "noopener";
    document.body.appendChild(link);
    link.click();
    link.remove();
  } catch {
    alert("No se pudo descargar el archivo. Puede que ya no esté disponible.");
  } finally {
    button.disabled = false;
  }
}

export function createFileCard(data) {
  const extension = extensionOf(data.fileName);
  const card = document.createElement("button");
  card.type = "button";
  card.className = `group-file-card is-${extension === "pdf" ? "pdf" : "docx"}`;
  card.setAttribute("aria-label", `Descargar ${data.fileName}`);
  card.innerHTML =
    '<span class="group-file-icon" aria-hidden="true"></span><span class="group-file-info"><strong data-no-translate></strong><small></small></span><svg class="group-file-download" viewBox="0 0 24 24" aria-hidden="true"><path d="M11 4h2v8.2l3.1-3.1 1.4 1.4L12 16l-5.5-5.5 1.4-1.4 3.1 3.1V4ZM5 18h14v2H5z"/></svg>';
  card.querySelector(".group-file-icon").textContent = extension === "pdf" ? "PDF" : "DOCX";
  card.querySelector("strong").textContent = data.fileName || "Documento";
  card.querySelector("small").textContent = formatSize(Number(data.fileSize) || 0);
  card.addEventListener("click", () => downloadGroupFile(data, card));
  return card;
}

// Botón del clip y ficha del documento, para los chats que se arman desde el código.
export function createFileControls(className) {
  const button = document.createElement("label");
  button.className = `chat-file-button ${className}`;
  button.title = `Enviar PDF o Word (máximo ${MAX_FILE_MB} MB)`;
  button.setAttribute("aria-label", "Enviar PDF o Word");
  button.innerHTML =
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M16.5 6v11.5a4 4 0 0 1-8 0V5a2.5 2.5 0 0 1 5 0v10.5a1 1 0 0 1-2 0V6H10v9.5a2.5 2.5 0 0 0 5 0V5a4 4 0 0 0-8 0v12.5a5.5 5.5 0 0 0 11 0V6h-1.5Z"/></svg><input class="group-chat-file-input" type="file">';
  button.querySelector("input").accept = `.pdf,.docx,${TYPES.pdf.mime},${TYPES.docx.mime}`;
  const preview = document.createElement("div");
  preview.className = "group-chat-file-preview hidden";
  preview.innerHTML =
    '<span data-no-translate></span><button type="button" aria-label="Quitar archivo">×</button>';
  return { button, preview };
}

// Conecta el clip y la ficha del documento elegido. notify muestra los avisos en cada chat.
export function bindFilePicker(chat, notify) {
  const input = chat.querySelector(".group-chat-file-input");
  const preview = chat.querySelector(".group-chat-file-preview");
  const picker = { file: null, clear: null };
  picker.clear = () => {
    picker.file = null;
    input.value = "";
    preview.classList.add("hidden");
    notify("");
  };
  input.onchange = async () => {
    const file = input.files?.[0];
    if (!file) return;
    const problem = await checkFile(file).catch(() => "No se pudo leer el archivo.");
    if (problem) {
      picker.clear();
      notify(problem);
      return;
    }
    picker.file = file;
    preview.querySelector("span").textContent = `${file.name} · ${formatSize(file.size)}`;
    preview.classList.remove("hidden");
    notify("");
  };
  preview.querySelector("button").onclick = picker.clear;
  return picker;
}
