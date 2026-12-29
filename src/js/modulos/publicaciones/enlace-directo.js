// Lleva a una publicación y la resalta. Si es antigua y no está en la lista, la busca.
import { highlightElement } from "../../nucleo/dom.js";
import { elements } from "../../nucleo/elementos.js";
import { appState } from "../../nucleo/estado.js";
import { db, doc, getDoc } from "../../nucleo/supabase/index.js";
import { activateTab } from "../../interfaz/navegacion.js";
import { placeByDate } from "./feed.js";
import { renderPost } from "./publicacion.js";

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const find = (postId) => document.getElementById(`post_${postId}`);

export async function goToPost(postId) {
  activateTab("home");
  // La lista tarda un poco en cargar.
  for (let attempt = 0; attempt < 30; attempt++) {
    if (find(postId) || elements.postsContainer.querySelector(":scope > .post")) break;
    await wait(300);
  }
  await wait(300);
  try {
    if (!find(postId)) {
      // Los permisos de la base de datos deciden si esta persona puede verla.
      const snap = await getDoc(doc(db, "posts", postId));
      const post = snap.exists() ? snap.data() : null;
      if (post && !appState.profile?.blockedUsers?.includes(post.authorId) && !find(postId)) {
        await renderPost(postId, post);
        placeByDate(find(postId));
      }
    }
  } catch (error) {
    console.warn("No se pudo buscar la publicación:", error);
  }
  const post = find(postId);
  if (!post) return alert("Publicación no encontrada o eliminada.");
  post.scrollIntoView({ behavior: "smooth", block: "center" });
  highlightElement(post);
}
