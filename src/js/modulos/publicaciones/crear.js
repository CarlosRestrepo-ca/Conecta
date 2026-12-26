// Compositor de publicaciones: texto, imágenes y video.
import { elements } from "../../nucleo/elementos.js";
import { getCurrentUser } from "../../nucleo/estado.js";
import { uploadFile } from "../../nucleo/archivos.js";
import { addDoc, collection, db, doc, getDoc, serverTimestamp } from "../../nucleo/supabase/index.js";

// Posting

// Selección y publicación de varias imágenes (o un único video) en una sola publicación.
let selectedPostFiles = [];
let selectedPostPreviewUrls = [];
let isUploadingPostFile = false;
const maxPostImages = 10;
const maxPostFileSize = 15 * 1024 * 1024;
const postImageInput = document.getElementById("postImageInput");
const postImagePreviewContainer = document.getElementById("postImagePreviewContainer");
const postImagePreviewGrid = document.getElementById("postImagePreviewGrid");
const postMediaSelectionLabel = document.getElementById("postMediaSelectionLabel");
const uploadPostImageBtn = document.getElementById("uploadPostImageBtn");
const postImageBtn = document.getElementById("postImageBtn");
const postInput = document.getElementById("postInput");
function resetPostMediaSelection() {
  selectedPostPreviewUrls.forEach((url) => URL.revokeObjectURL(url));
  selectedPostPreviewUrls = [];
  selectedPostFiles = [];
  postImageInput.value = "";
  postImagePreviewGrid.replaceChildren();
  postMediaSelectionLabel.textContent = "";
  postImagePreviewContainer.style.display = "none";
  uploadPostImageBtn.style.display = "none";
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

    postImagePreviewContainer.style.display = "block";
    uploadPostImageBtn.textContent = videos.length
      ? "Subir video"
      : `Subir ${files.length > 1 ? `${files.length} imágenes` : "imagen"}`;
    uploadPostImageBtn.style.display = "inline-block";
  });
  uploadPostImageBtn.addEventListener("click", async () => {
    if (!selectedPostFiles.length) return alert("No hay archivos seleccionados para subir.");
    if (isUploadingPostFile) return;
    if (!getCurrentUser()) return alert("Debes iniciar sesión para publicar.");

    isUploadingPostFile = true;
    uploadPostImageBtn.disabled = true;
    postImageInput.disabled = true;
    if (postImageBtn) postImageBtn.disabled = true;
    uploadPostImageBtn.textContent = "Subiendo…";

    try {
      const files = [...selectedPostFiles];
      const isVideo = files[0].type.startsWith("video/");
      const urls = await Promise.all(files.map(uploadPostMediaFile));
      const userDoc = await getDoc(doc(db, "users", getCurrentUser().uid));
      if (!userDoc.exists()) throw new Error("Usuario no encontrado.");
      const userData = userDoc.data();
      const authorName = userData.profile?.name?.trim() || userData.username || "Usuario";

      await addDoc(collection(db, "posts"), {
        authorId: getCurrentUser().uid,
        authorName,
        authorUsername: userData.username || "",
        text: postInput.value.trim(),
        image: isVideo ? "" : urls[0],
        images: isVideo ? [] : urls,
        video: isVideo ? urls[0] : "",
        reactions: {},
        timestamp: serverTimestamp(),
        privacy: document.getElementById("postPrivacy").value || "public",
      });

      alert(isVideo ? "Archivo publicado correctamente." : "Imágenes publicadas correctamente.");
      postInput.value = "";
      document.getElementById("postPrivacy").value = "public";
      resetPostMediaSelection();
    } catch (err) {
      alert("Error al subir archivo: " + err.message);
    } finally {
      isUploadingPostFile = false;
      uploadPostImageBtn.disabled = false;
      postImageInput.disabled = false;
      if (postImageBtn) postImageBtn.disabled = false;
      uploadPostImageBtn.textContent =
        selectedPostFiles.length > 1 ? `Subir ${selectedPostFiles.length} imágenes` : "Subir";
    }
  });
  // Modificar onsubmit para evitar publicar texto si hay archivo seleccionado
  elements.postForm.onsubmit = async (e) => {
    e.preventDefault();

    // Publica los archivos seleccionados como una única publicación multimedia.
    if (selectedPostFiles.length) {
      return alert('Usa el botón "Subir" para publicar los archivos seleccionados.');
    }

    if (!getCurrentUser()) return alert("Debes iniciar sesión para publicar.");

    const text = postInput.value.trim();
    if (!text) return alert("Debes escribir un texto para publicar.");

    try {
      const privacy = document.getElementById("postPrivacy").value || "public";
      const userDoc = await getDoc(doc(db, "users", getCurrentUser().uid));
      if (!userDoc.exists()) throw new Error("Usuario no encontrado.");
      const userData = userDoc.data();
      const authorName = userData.profile?.name?.trim() !== "" ? userData.profile.name : userData.username;

      await addDoc(collection(db, "posts"), {
        authorId: getCurrentUser().uid,
        authorName,
        authorUsername: userData.username,

        text,
        image: "",
        images: [],
        video: "",
        reactions: {},
        timestamp: serverTimestamp(),
        privacy,
      });
      postInput.value = "";
      document.getElementById("postPrivacy").value = "public";
    } catch (err) {
      alert("Error al publicar texto: " + err.message);
    }
  };
}
