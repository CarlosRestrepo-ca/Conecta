// Publica una historia de texto, foto o video.
import { $ } from "../../nucleo/dom.js";
import { uploadMedia } from "../../nucleo/archivos.js";
import { addDoc, collection, db, doc, getDoc, serverTimestamp } from "../../nucleo/supabase/index.js";
import { communityState, displayName, escapeText } from "../comunidad/comun.js";
import { loadStories } from "./historias.js";

const storyForm = $("storyForm");
const storyMediaInput = $("storyMediaInput");
const storyStatus = $("storyMediaStatus");
const publishStoryBtn = $("publishStoryBtn");
const maxStoryImageSize = 15 * 1024 * 1024;
const maxStoryVideoSize = 50 * 1024 * 1024;
function getVideoDuration(file) {
  return new Promise((resolve, reject) => {
    const video = document.createElement("video");
    const url = URL.createObjectURL(file);
    video.preload = "metadata";
    video.onloadedmetadata = () => {
      const duration = video.duration;
      URL.revokeObjectURL(url);
      if (Number.isFinite(duration)) resolve(duration);
      else reject(new Error("No se pudo verificar la duración del video."));
    };
    video.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("No se pudo leer el video seleccionado."));
    };
    video.src = url;
  });
}

async function uploadStoryMedia(file) {
  const mediaType = file.type.startsWith("video/") ? "video" : "image";
  const data = await uploadMedia(file, mediaType);
  const uploadedDuration = Number(data.duration);
  if (mediaType === "video" && (!Number.isFinite(uploadedDuration) || uploadedDuration > 30)) {
    throw new Error("El video debe durar 30 segundos o menos.");
  }
  return { mediaUrl: data.secure_url, mediaType };
}

export function iniciarPublicarHistoria() {
  storyMediaInput?.addEventListener("change", async () => {
    const file = storyMediaInput.files?.[0];
    if (!file) {
      if (storyStatus)
        storyStatus.textContent = "Puedes publicar texto, una foto o un video de hasta 30 segundos.";
      return;
    }
    if (
      storyMediaInput.files.length !== 1 ||
      (!file.type.startsWith("image/") && !file.type.startsWith("video/"))
    ) {
      storyMediaInput.value = "";
      if (storyStatus) storyStatus.textContent = "Selecciona una foto o un solo video.";
      return;
    }
    const isVideo = file.type.startsWith("video/");
    if (file.size > (isVideo ? maxStoryVideoSize : maxStoryImageSize)) {
      storyMediaInput.value = "";
      if (storyStatus)
        storyStatus.textContent = isVideo
          ? "El video no puede superar 50 MB."
          : "La foto no puede superar 15 MB.";
      return;
    }
    if (isVideo) {
      try {
        const duration = await getVideoDuration(file);
        if (duration > 30) {
          storyMediaInput.value = "";
          if (storyStatus) storyStatus.textContent = "El video debe durar 30 segundos o menos.";
          return;
        }
      } catch (error) {
        storyMediaInput.value = "";
        if (storyStatus) storyStatus.textContent = error.message;
        return;
      }
    }
    if (storyStatus)
      storyStatus.textContent = `${isVideo ? "Video" : "Foto"} listo para publicar: ${file.name}`;
  });
  storyForm?.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!communityState.activeUser) return alert("Debes iniciar sesión para publicar una historia.");
    const text = escapeText($("storyText").value);
    const file = storyMediaInput.files?.[0] || null;
    if (!text && !file) return alert("Escribe una historia o selecciona una foto o un video.");
    if (file?.type.startsWith("video/")) {
      try {
        if ((await getVideoDuration(file)) > 30) {
          storyMediaInput.value = "";
          if (storyStatus) storyStatus.textContent = "El video debe durar 30 segundos o menos.";
          return;
        }
      } catch (error) {
        storyMediaInput.value = "";
        if (storyStatus) storyStatus.textContent = error.message;
        return;
      }
    }

    publishStoryBtn.disabled = true;
    publishStoryBtn.textContent = "Publicando…";
    try {
      const userSnap = await getDoc(doc(db, "users", communityState.activeUser.uid));
      const data = userSnap.exists() ? userSnap.data() : {};
      const uploadedMedia = file ? await uploadStoryMedia(file) : {};
      const created = Date.now();
      await addDoc(collection(db, "stories"), {
        authorId: communityState.activeUser.uid,
        authorName: displayName(data),
        text,
        ...uploadedMedia,
        createdAt: serverTimestamp(),
        expiresAt: new Date(created + 24 * 60 * 60 * 1000),
      });
      storyForm.reset();
      if (storyStatus)
        storyStatus.textContent = "Puedes publicar texto, una foto o un video de hasta 30 segundos.";
      await loadStories();
      alert("Historia publicada. Estará disponible durante 24 horas.");
    } catch (error) {
      alert(`No se pudo publicar la historia: ${error.message}`);
    } finally {
      publishStoryBtn.disabled = false;
      publishStoryBtn.textContent = "Publicar historia";
    }
  });
}
