// Compositor de publicaciones: texto, imágenes y video.
import { crearAvatar } from "../../nucleo/avatar.js";
import { elements } from "../../nucleo/elementos.js";
import { getCurrentUser } from "../../nucleo/estado.js";
import { uploadFile } from "../../nucleo/archivos.js";
import {
  addDoc,
  auth,
  collection,
  db,
  doc,
  getDoc,
  onAuthStateChanged,
  serverTimestamp,
} from "../../nucleo/supabase/index.js";

// Posting

// Selección y publicación de varias imágenes (o un único video) en una sola publicación.
let selectedPostFiles = [];
let selectedPostPreviewUrls = [];
const maxPostImages = 10;
const maxPostFileSize = 15 * 1024 * 1024;
const postImageInput = document.getElementById("postImageInput");
const postImagePreviewContainer = document.getElementById("postImagePreviewContainer");
const postImagePreviewGrid = document.getElementById("postImagePreviewGrid");
const postMediaSelectionLabel = document.getElementById("postMediaSelectionLabel");
const postSubmitBtn = document.getElementById("postSubmitBtn");
const pollComposer = document.getElementById("pollComposer");
const postImageBtn = document.getElementById("postImageBtn");
const postInput = document.getElementById("postInput");
function resetPostMediaSelection() {
  selectedPostPreviewUrls.forEach((url) => URL.revokeObjectURL(url));
  selectedPostPreviewUrls = [];
  selectedPostFiles = [];
  postImageInput.value = "";
  postImagePreviewGrid.replaceChildren();
  postMediaSelectionLabel.textContent = "";
  postImagePreviewContainer.hidden = true;
}

const uploadPostMediaFile = (file) => uploadFile(file, file.type.startsWith("video/") ? "video" : "image");

export function iniciarCrearPublicacion() {
  postImageBtn?.addEventListener("click", () => postImageInput.click());
  postImageInput.addEventListener("change", () => {
    const files = [...postImageInput.files];
    if (!files.length) {
      resetPostMediaSelection();
      return;
    }

    const videos = files.filter((file) => file.type.startsWith("video/"));
    const invalidType = files.some(
      (file) => !file.type.startsWith("image/") && !file.type.startsWith("video/"),
    );
    if (invalidType || (videos.length && (videos.length !== 1 || files.length !== 1))) {
      resetPostMediaSelection();
      alert("Selecciona hasta 10 imágenes o un solo video por publicación.");
      return;
    }
    if (
      files.length > maxPostImages ||
      (!videos.length && files.some((file) => file.size > maxPostFileSize))
    ) {
      resetPostMediaSelection();
      alert("Puedes seleccionar hasta 10 imágenes de máximo 15 MB cada una, o un solo video.");
      return;
    }

    resetPostMediaSelection();
    selectedPostFiles = files;
    postImagePreviewGrid.classList.toggle("single-preview", files.length === 1);

    if (videos.length) {
      postMediaSelectionLabel.textContent = `Video seleccionado: ${files[0].name}`;
    } else {
      files.forEach((file, index) => {
        const url = URL.createObjectURL(file);
        selectedPostPreviewUrls.push(url);
        const image = document.createElement("img");
        image.src = url;
        image.alt = `Vista previa ${index + 1}: ${file.name}`;
        image.loading = "lazy";
        postImagePreviewGrid.appendChild(image);
      });
      postMediaSelectionLabel.textContent = `${files.length} ${files.length === 1 ? "imagen seleccionada" : "imágenes seleccionadas"}`;
    }

    postImagePreviewContainer.hidden = false;
  });
  document.getElementById("clearPostMediaBtn")?.addEventListener("click", resetPostMediaSelection);
  document.getElementById("openPollBtn")?.addEventListener("click", () => {
    pollComposer.open = !pollComposer.open;
    if (pollComposer.open) document.getElementById("pollQuestion")?.focus();
  });
  onAuthStateChanged(auth, (user) => {
    document
      .getElementById("postComposerAvatar")
      ?.replaceChildren(...(user ? [crearAvatar(user.uid, user.displayName || "")] : []));
  });

  // Publicar envía el texto y los archivos juntos.
  elements.postForm.onsubmit = async (event) => {
    event.preventDefault();
    if (postSubmitBtn.disabled) return;
    const user = getCurrentUser();
    if (!user) return alert("Debes iniciar sesión para publicar.");
    const text = postInput.value.trim();
    const files = [...selectedPostFiles];
    if (!text && !files.length) {
      postInput.focus();
      return alert("Escribe un texto o elige una foto o un video para publicar.");
    }

    const controls = [postSubmitBtn, postImageBtn, postImageInput];
    controls.forEach((control) => (control.disabled = true));
    postSubmitBtn.textContent = files.length ? "Subiendo…" : "Publicando…";
    try {
      const userDoc = await getDoc(doc(db, "users", user.uid));
      if (!userDoc.exists()) throw new Error("Usuario no encontrado.");
      const userData = userDoc.data();
      const isVideo = Boolean(files[0]?.type.startsWith("video/"));
      const urls = await Promise.all(files.map(uploadPostMediaFile));

      await addDoc(collection(db, "posts"), {
        authorId: user.uid,
        authorName: userData.profile?.name?.trim() || userData.username || "Usuario",
        authorUsername: userData.username || "",
        text,
        image: isVideo ? "" : urls[0] || "",
        images: isVideo ? [] : urls,
        video: isVideo ? urls[0] : "",
        reactions: {},
        timestamp: serverTimestamp(),
        privacy: document.getElementById("postPrivacy").value || "public",
      });
      postInput.value = "";
      document.getElementById("postPrivacy").value = "public";
      resetPostMediaSelection();
    } catch (error) {
      alert("No se pudo publicar: " + error.message);
    } finally {
      controls.forEach((control) => (control.disabled = false));
      postSubmitBtn.textContent = "Publicar";
    }
  };
}
