// Partes de una publicación: menú, fecha, video, imágenes y botón de reacción.
import { openImageLightbox } from "../../interfaz/visor-imagenes.js";
import { elements } from "../../nucleo/elementos.js";
import { getCurrentUser } from "../../nucleo/estado.js";
import { db, deleteDoc, doc, increment, updateDoc } from "../../nucleo/supabase/index.js";
import { setupPressReaction } from "./reacciones.js";

// Render each post
// Render each post with options menu °°°
// Botón "•••" de una publicación y su menú (eliminar y compartir).
export function createPostMenu(postId, postData) {
  // Botón menú °°°
  const menuBtn = document.createElement("button");
  menuBtn.textContent = "•••";
  menuBtn.title = "Opciones de publicación";
  menuBtn.style.background = "#77770";
  menuBtn.style.border = "none";
  menuBtn.style.fontSize = "10px";
  menuBtn.style.cursor = "pointer";
  menuBtn.style.userSelect = "none";
  menuBtn.style.display = "inline-flex";
  menuBtn.style.width = "max-content";
  menuBtn.style.minWidth = "0";
  menuBtn.style.padding = "4px 8px";
  menuBtn.style.boxSizing = "border-box";
  menuBtn.style.alignItems = "center";
  menuBtn.style.justifyContent = "center";

  // Estilos para posicionarlo a la derecha sin desplazar texto
  menuBtn.style.position = "absolute";
  menuBtn.style.right = "0";
  menuBtn.style.top = "50%";
  menuBtn.style.transform = "translateY(-50%)";
  menuBtn.style.left = "auto";

  // Crear menú de opciones desplegable
  const menu = document.createElement("div");
  menu.style.position = "absolute";
  menu.style.top = "100%";
  menu.style.right = "0";
  menu.style.background = "white";
  menu.style.boxShadow = "0 2px 8px rgba(0,0,0,0.15)";
  menu.style.borderRadius = "8px";
  menu.style.padding = "6px 12px";
  menu.style.display = "none";
  menu.style.zIndex = "1000";
  menu.style.minWidth = "150px";
  menu.style.fontSize = "14px";
  menu.style.userSelect = "none";

  // Opción eliminar publicación (solo para autor)
  if (getCurrentUser()?.uid === postData.authorId) {
    const deleteOption = document.createElement("div");
    deleteOption.textContent = "Eliminar publicación";
    deleteOption.style.padding = "6px 8px";
    deleteOption.style.cursor = "pointer";
    deleteOption.style.color = "#e63946";
    deleteOption.addEventListener("click", async () => {
      if (confirm("¿Eliminar esta publicación?")) {
        try {
          await deleteDoc(doc(db, "posts", postId));
          menu.style.display = "none";
        } catch (e) {
          alert("Error eliminando publicación: " + e.message);
        }
      }
    });
    menu.appendChild(deleteOption);
  }

  // Opción compartir publicación
  const shareOption = document.createElement("div");
  shareOption.textContent = "Compartir publicación";
  shareOption.style.padding = "6px 8px";
  shareOption.style.cursor = "pointer";
  shareOption.style.color = "#2170FF";

  shareOption.addEventListener("click", async () => {
    if (!getCurrentUser()) {
      alert("Debes iniciar sesión para compartir publicaciones.");
      elements.authSection.classList.remove("hidden");
      const appElement = document.getElementById("app");
      if (appElement) appElement.style.display = "none";
      menu.style.display = "none";
      return;
    }
    const url = new URL(window.location.href);
    url.hash = `post_${postId}`;
    try {
      if (navigator.share) {
        await navigator.share({
          title: "Publicación en CONECTA",
          text: postData.text || "Publicación en CONECTA",
          url: url.toString(),
        });
      } else if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(url.toString());
        alert("Enlace copiado al portapapeles");
      } else {
        // Fallback simple para navegadores sin Clipboard API
        prompt("Copia el enlace de la publicación:", url.toString());
      }
    } catch (e) {
      alert("Error compartiendo: " + e.message);
    }
    menu.style.display = "none";
  });

  menu.appendChild(shareOption);

  // Botón para cerrar menú fuera del botón (~evento global)
  function closeMenuOnClickOutside(ev) {
    if (!menu.contains(ev.target) && ev.target !== menuBtn) {
      menu.style.display = "none";
      document.removeEventListener("click", closeMenuOnClickOutside);
    }
  }

  menuBtn.addEventListener("click", (ev) => {
    ev.stopPropagation(); // evitar colapsar inmediato
    if (menu.style.display === "none") {
      menu.style.display = "block";
      document.addEventListener("click", closeMenuOnClickOutside);
    } else {
      menu.style.display = "none";
      document.removeEventListener("click", closeMenuOnClickOutside);
    }
  });

  return [menuBtn, menu];
}

// Fecha de la publicación con el icono de su privacidad.
export function createPostDate(postData) {
  // Fecha con emoji y el icono de privacidad
  const dateEl = document.createElement("div");
  dateEl.className = "post-date";
  const postDate = postData.timestamp?.toDate ? postData.timestamp.toDate() : null;
  const dateText = postDate ? postDate.toLocaleString() : "";
  if (postDate) {
    const year = postDate.getFullYear();
    const month = String(postDate.getMonth() + 1).padStart(2, "0");
    const day = String(postDate.getDate()).padStart(2, "0");
    dateEl.dataset.date = `${year}-${month}-${day}`;
  }

  // Mapea privacidad a icono
  const privacyIcons = {
    public: "https://uploads.onecompiler.io/448k9pkeq/448kbzjkm/publico.png",
    friends: "https://uploads.onecompiler.io/448k9pkeq/448kbzjkm/amigos.png",
    private: "https://uploads.onecompiler.io/448k9pkeq/448kbzjkm/solo%20yo.png",
  };
  const privacy = postData.privacy || "public";
  const privacyIconUrl = privacyIcons[privacy] || privacyIcons.public;

  // Crear img para icono privacidad
  const privacyImg = document.createElement("img");
  privacyImg.src = privacyIconUrl;
  privacyImg.alt = privacy === "public" ? "Público" : privacy === "friends" ? "Amigos" : "Solo yo";
  privacyImg.title = privacyImg.alt;
  privacyImg.style.width = "15px"; //tamaño íconos de privacidad
  privacyImg.style.height = "15px";
  privacyImg.style.verticalAlign = "middle";
  privacyImg.style.marginLeft = "8px";

  // Texto de la fecha de la publicación
  dateEl.textContent = dateText;
  dateEl.appendChild(privacyImg);

  return dateEl;
}

// Video de la publicación con su contador de vistas.
export function appendPostVideo(postDiv, postId, postData) {
  const videoEl = document.createElement("video");
  videoEl.src = postData.video;
  videoEl.controls = true;
  videoEl.preload = "metadata";
  videoEl.style.maxWidth = "100%";
  videoEl.style.maxHeight = "500px";
  videoEl.style.borderRadius = "10px";
  videoEl.style.marginTop = "3px";
  postDiv.appendChild(videoEl);

  const initialViews = Math.max(0, Number(postData.videoViews) || 0);
  const viewCounter = document.createElement("small");
  viewCounter.className = "post-video-views";
  viewCounter.dataset.count = String(initialViews);
  viewCounter.textContent = `👁 ${initialViews} vistas`;
  viewCounter.setAttribute("aria-label", `Visualizaciones: ${initialViews}`);
  postDiv.appendChild(viewCounter);

  let countedThisPlayback = false;
  videoEl.addEventListener("playing", async () => {
    if (countedThisPlayback || !getCurrentUser()) return;
    countedThisPlayback = true;
    try {
      await updateDoc(doc(db, "posts", postId), { videoViews: increment(1) });
      // Las publicaciones del feed reciben el total actualizado desde Supabase.
      // En perfiles, actualiza también el indicador que no tiene listener en vivo.
      if (!postDiv.closest("#postsContainer")) {
        const nextViews = (Number(viewCounter.dataset.count) || initialViews) + 1;
        viewCounter.dataset.count = String(nextViews);
        viewCounter.textContent = `👁 ${nextViews} vistas`;
        viewCounter.setAttribute("aria-label", `Visualizaciones: ${nextViews}`);
      }
    } catch (error) {
      countedThisPlayback = false;
      console.warn("No se pudo registrar la visualización del video:", error);
    }
  });
  videoEl.addEventListener("ended", () => {
    countedThisPlayback = false;
  });
}

// Cuadrícula de imágenes; al pulsar una se abre el visor.
export function createPostImages(imageUrls) {
  const imageGrid = document.createElement("div");
  imageGrid.className = `post-image-grid${imageUrls.length === 1 ? " single-image" : ""}`;
  imageUrls.forEach((url, index) => {
    const imageButton = document.createElement("button");
    imageButton.type = "button";
    imageButton.className = "post-image-trigger";
    imageButton.setAttribute("aria-label", `Ver imagen ${index + 1} de ${imageUrls.length}`);
    const imgEl = document.createElement("img");
    imgEl.src = url;
    imgEl.alt = `Imagen ${index + 1} de la publicación`;
    imgEl.loading = "lazy";
    imgEl.decoding = "async";
    imgEl.onerror = () => {
      imgEl.alt = "Imagen no disponible";
      imgEl.style.opacity = "0.4";
    };
    imageButton.appendChild(imgEl);
    imageButton.addEventListener("click", () => openImageLightbox(imageUrls, index));
    imageGrid.appendChild(imageButton);
  });
  return imageGrid;
}

// Botón de corazón: al mantenerlo pulsado muestra todas las reacciones.
export function createReactionButton(postDiv, postId, postData) {
  // Crear botón de reacción corazón
  const reactionButton = document.createElement("button");
  reactionButton.className = "reaction-icon";
  reactionButton.title = "Mantén presionado para elegir una reacción";
  reactionButton.setAttribute(
    "aria-label",
    "Reaccionar a la publicación. Mantén presionado para elegir una reacción.",
  );
  reactionButton.style.position = "relative";
  reactionButton.style.fontSize = "24px";
  reactionButton.style.lineHeight = "1";
  reactionButton.style.width = "36px";
  reactionButton.style.height = "36px";
  reactionButton.style.padding = "0";
  reactionButton.style.display = "flex";
  reactionButton.style.justifyContent = "center";
  reactionButton.style.alignItems = "center";
  reactionButton.style.userSelect = "none";
  reactionButton.style.border = "none";
  reactionButton.style.background = "transparent";
  reactionButton.style.cursor = "pointer";
  reactionButton.style.borderRadius = "6px";

  const emojiSpan = document.createElement("span");
  emojiSpan.textContent = "❤️";
  emojiSpan.setAttribute("aria-hidden", "true");
  reactionButton.appendChild(emojiSpan);

  const pressHandler = setupPressReaction(postDiv, postId, postData);
  pressHandler.setReactionIcon(reactionButton);

  reactionButton.addEventListener("pointerdown", pressHandler.onPointerDown);
  reactionButton.addEventListener("pointerup", pressHandler.onPointerUp);
  reactionButton.addEventListener("pointercancel", pressHandler.onPointerLeave);
  reactionButton.addEventListener("pointerleave", pressHandler.onPointerLeave);
  reactionButton.addEventListener("contextmenu", (e) => e.preventDefault());

  return reactionButton;
}
