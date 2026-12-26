// Abre una publicación desde un enlace compartido o una notificación.
import { highlightElement } from "../../nucleo/dom.js";
import { activateTab } from "../../interfaz/navegacion.js";
import { elements } from "../../nucleo/elementos.js";
import { getCurrentUser } from "../../nucleo/estado.js";

// Scroll and highlight a post by id
export function goToPost(postId) {
  activateTab("home");
  setTimeout(() => {
    const postEl = document.getElementById(`post_${postId}`);
    if (postEl) {
      postEl.scrollIntoView({ behavior: "smooth", block: "center" });
      highlightElement(postEl);
    }
  }, 400);
}

export function iniciarEnlaceDirecto() {
  // Detectar si hay hash y si apunta a una publicación y mostrarla con scroll
  window.addEventListener("load", () => {
    if (window.location.hash) {
      const hash = window.location.hash.substring(1);
      if (hash.startsWith("post_")) {
        const postId = hash.substring(5);
        // Si no está autenticado, mostrar login
        if (!getCurrentUser()) {
          alert("Debes iniciar sesión o registrarte para ver esta publicación.");
          elements.authSection.classList.remove("hidden");
          const appElement = document.getElementById("app");
          if (appElement) appElement.style.display = "none";
        } else {
          // Mostrar pestaña home y luego scroll a la publicación
          activateTab("home");
          setTimeout(() => {
            const postEl = document.getElementById(`post_${postId}`);
            if (postEl) {
              postEl.scrollIntoView({ behavior: "smooth", block: "center" });
              postEl.style.backgroundColor = "#ffff88";
              setTimeout(() => {
                postEl.style.transition = "background-color 2500ms ease";
                postEl.style.backgroundColor = "";
              }, 2000);
            } else {
              alert("Publicación no encontrada o eliminada.");
            }
          }, 500);
        }
      }
    }
  });
}
