// Fotos del chat: compresión y vista previa.
import { el, scrollChatToEnd, setChatNotice } from "./comun.js";
import { cipasState, MAX_IMAGE_DATA_LENGTH, MAX_IMAGE_SIDE, MAX_PHOTO_BYTES, ui } from "./estado.js";

// ---------- Fotos ----------
function compressImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      const scale = Math.min(1, MAX_IMAGE_SIDE / Math.max(img.width, img.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      const ctx = canvas.getContext("2d");
      if (!ctx) return reject(new Error("Tu navegador no puede procesar la imagen."));
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      let quality = 0.82;
      let dataUrl = canvas.toDataURL("image/jpeg", quality);
      while (dataUrl.length > MAX_IMAGE_DATA_LENGTH && quality > 0.4) {
        quality -= 0.1;
        dataUrl = canvas.toDataURL("image/jpeg", quality);
      }
      if (dataUrl.length > MAX_IMAGE_DATA_LENGTH) return reject(new Error("La foto es demasiado grande."));
      resolve(dataUrl);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("No se pudo leer la imagen."));
    };
    img.src = url;
  });
}

export async function handlePhotoPicked(file) {
  if (!file) return;
  if (!file.type.startsWith("image/")) return setChatNotice("Selecciona un archivo de imagen.", true);
  if (file.size > MAX_PHOTO_BYTES) return setChatNotice("La foto supera 8 MB.", true);
  setChatNotice("Preparando foto…");
  try {
    cipasState.pendingImage = { dataUrl: await compressImage(file) };
    setChatNotice("");
    renderPreview();
  } catch (error) {
    setChatNotice(error.message, true);
  }
}

export function renderPreview() {
  const box = ui.preview;
  if (!box) return;
  box.replaceChildren();
  box.hidden = !cipasState.pendingImage;
  if (!cipasState.pendingImage) return;
  const img = el("img");
  img.src = cipasState.pendingImage.dataUrl;
  img.alt = "Vista previa de la foto";
  const label = el("span", "cipaui-chat-preview-name", "Foto lista. Escribe un pie de foto o pulsa enviar.");
  const remove = el("button", "cipaui-chat-preview-remove", "Quitar");
  remove.type = "button";
  remove.onclick = () => {
    cipasState.pendingImage = null;
    renderPreview();
  };
  box.append(img, label, remove);
  scrollChatToEnd();
}
