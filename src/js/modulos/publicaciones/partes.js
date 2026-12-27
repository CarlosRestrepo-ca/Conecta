// Partes de una publicación: menú, fecha, texto, video e imágenes.
import { icono } from "../../interfaz/iconos.js";
import { openImageLightbox } from "../../interfaz/visor-imagenes.js";
import { elements } from "../../nucleo/elementos.js";
import { getCurrentUser } from "../../nucleo/estado.js";
import { fechaCompleta, fechaCorta } from "../../nucleo/fechas.js";
import { db, deleteDoc, doc, increment, updateDoc } from "../../nucleo/supabase/index.js";

const LONG_TEXT = 420;

export async function sharePost(postId, postData) {
  if (!getCurrentUser()) {
    alert("Debes iniciar sesión para compartir publicaciones.");
    elements.authSection.classList.remove("hidden");
    const appElement = document.getElementById("app");
    if (appElement) appElement.style.display = "none";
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
    } else if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(url.toString());
      alert("Enlace copiado al portapapeles");
    } else {
      // Navegadores sin portapapeles.
      prompt("Copia el enlace de la publicación:", url.toString());
    }
  } catch (error) {
    // Cerrar el menú de compartir del celular no es un error.
    if (error.name !== "AbortError") alert("Error compartiendo: " + error.message);
  }
}

function menuOption(name, label, action, className = "") {
  const option = document.createElement("button");
  option.type = "button";
  option.className = `pb-opcion ${className}`.trim();
  option.innerHTML = `${icono(name)}<span>${label}</span>`;
  option.addEventListener("click", action);
  return option;
}

// Botón de opciones de una publicación (eliminar y compartir).
export function createPostMenu(postId, postData) {
  const wrap = document.createElement("div");
  wrap.className = "pb-menu";
  const button = document.createElement("button");
  button.type = "button";
  button.className = "pb-menu-boton";
  button.title = "Opciones de publicación";
  button.setAttribute("aria-label", "Opciones de publicación");
  button.setAttribute("aria-expanded", "false");
  button.innerHTML = icono("menu");
  const menu = document.createElement("div");
  menu.className = "pb-menu-lista";
  menu.hidden = true;

  const closeOutside = (event) => {
    if (!wrap.contains(event.target)) toggle(false);
  };
  function toggle(open) {
    menu.hidden = !open;
    button.setAttribute("aria-expanded", String(open));
    document[open ? "addEventListener" : "removeEventListener"]("click", closeOutside, true);
  }

  menu.append(
    menuOption("compartir", "Compartir publicación", () => {
      toggle(false);
      sharePost(postId, postData);
    }),
  );
  if (getCurrentUser()?.uid === postData.authorId)
    menu.append(
      menuOption(
        "borrar",
        "Eliminar publicación",
        async () => {
          toggle(false);
          if (!confirm("¿Eliminar esta publicación?")) return;
          try {
            await deleteDoc(doc(db, "posts", postId));
            // En el perfil no hay escucha en vivo: se retira aquí.
            wrap.closest("#profileUserPosts .post")?.remove();
          } catch (error) {
            alert("Error eliminando publicación: " + error.message);
          }
        },
        "is-danger",
      ),
    );
  button.addEventListener("click", () => toggle(menu.hidden));
  wrap.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || menu.hidden) return;
    toggle(false);
    button.focus();
  });
  wrap.append(button, menu);
  return wrap;
}

// Fecha de la publicación con el icono de su privacidad.
export function createPostDate(postData) {
  const dateEl = document.createElement("div");
  dateEl.className = "post-date";
  const date = postData.timestamp?.toDate?.() || null;
  if (date) {
    const pad = (value) => String(value).padStart(2, "0");
    dateEl.dataset.date = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  }
  const time = document.createElement("time");
  time.dataset.noTranslate = "";
  time.textContent = fechaCorta(date);
  time.title = fechaCompleta(date);
  const [name, label] = { friends: ["amigos", "Amigos"], private: ["privado", "Solo yo"] }[
    postData.privacy
  ] || ["publico", "Público"];
  const privacy = document.createElement("span");
  privacy.className = "pb-privacidad";
  privacy.innerHTML = `${icono(name)}<span>${label}</span>`;
  dateEl.append(time, privacy);
  return dateEl;
}

// Los textos largos se muestran recortados con un botón para leerlos completos.
export function createPostText(text) {
  const fragment = document.createDocumentFragment();
  const textEl = document.createElement("div");
  textEl.className = "post-text";
  textEl.textContent = text.trim();
  fragment.append(textEl);
  if (text.length > LONG_TEXT || text.split("\n").length > 8) {
    textEl.classList.add("is-clamped");
    const more = document.createElement("button");
    more.type = "button";
    more.className = "pb-ver-mas";
    more.textContent = "Ver más";
    more.addEventListener("click", () => {
      more.textContent = textEl.classList.toggle("is-clamped") ? "Ver más" : "Ver menos";
    });
    fragment.append(more);
  }
  return fragment;
}

// Video de la publicación con su contador de vistas.
export function appendPostVideo(postDiv, postId, postData) {
  const videoEl = document.createElement("video");
  videoEl.src = postData.video;
  videoEl.controls = true;
  videoEl.preload = "metadata";
  postDiv.appendChild(videoEl);

  const initialViews = Math.max(0, Number(postData.videoViews) || 0);
  const viewCounter = document.createElement("small");
  viewCounter.className = "post-video-views";
  viewCounter.dataset.count = String(initialViews);
  viewCounter.textContent = `${initialViews} vistas`;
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
        viewCounter.textContent = `${nextViews} vistas`;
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
  imageGrid.dataset.count = String(Math.min(imageUrls.length, 4));
  // Con más de cuatro fotos, la última indica cuántas faltan; todas se ven en el visor.
  imageUrls.slice(0, 4).forEach((url, index) => {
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
    if (index === 3 && imageUrls.length > 4) imageButton.dataset.more = `+${imageUrls.length - 4}`;
    imageButton.addEventListener("click", () => openImageLightbox(imageUrls, index));
    imageGrid.appendChild(imageButton);
  });
  return imageGrid;
}
