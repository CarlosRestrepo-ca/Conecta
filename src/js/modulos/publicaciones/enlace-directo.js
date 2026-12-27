// Lleva a una publicación de la lista y la resalta.
import { highlightElement } from "../../nucleo/dom.js";
import { activateTab } from "../../interfaz/navegacion.js";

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
