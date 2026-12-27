// Lleva al lugar correcto al pulsar un aviso o abrir un enlace a una publicación.
import { highlightElement } from "../../nucleo/dom.js";
import { auth, onAuthStateChanged } from "../../nucleo/supabase/index.js";
import { getUserName } from "../../nucleo/usuarios.js";
import { activateTab } from "../../interfaz/navegacion.js";
import { abrirFelicitacion } from "../cumpleanos/cartas.js";
import { openChat } from "../mensajes/chat.js";

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function showPost(postId) {
  activateTab("home");
  // Las publicaciones tardan un poco en cargar.
  for (let attempt = 0; attempt < 30; attempt++) {
    const post = document.getElementById(`post_${postId}`);
    if (post) {
      post.scrollIntoView({ behavior: "smooth", block: "center" });
      highlightElement(post);
      return;
    }
    await wait(300);
  }
  alert("Publicación no encontrada o eliminada.");
}

async function openFromHash() {
  const [, kind, id = ""] = /^#(post|chat|grupo|cumple|amigos|avisos)(?:_(.+))?$/.exec(location.hash) || [];
  if (!kind) return;
  if (!auth.currentUser) {
    if (kind === "post") alert("Debes iniciar sesión o registrarte para ver esta publicación.");
    return;
  }
  // Se limpia la dirección para que el mismo aviso pueda volver a abrirse.
  history.replaceState(null, "", location.pathname + location.search);
  if (kind === "post") await showPost(id);
  if (kind === "cumple") {
    activateTab("home");
    await abrirFelicitacion(id);
  }
  if (kind === "amigos") activateTab("users");
  if (kind === "avisos") activateTab("notifications");
  if (kind === "chat") {
    activateTab("messages");
    await openChat(await getUserName(id), id);
  }
  if (kind === "grupo") {
    activateTab("messages");
    await window.openCampusGroupFromNotification?.(id);
  }
}

const open = () => openFromHash().catch((error) => console.warn("No se pudo abrir el aviso:", error));

export function iniciarAbrirAviso() {
  window.addEventListener("hashchange", open);
  navigator.serviceWorker?.addEventListener("message", (event) => {
    if (event.data?.type !== "abrir-aviso") return;
    const hash = new URL(event.data.url, location.href).hash;
    if (hash) location.hash = hash;
  });
  // Al entrar se espera a que la aplicación termine de prepararse.
  onAuthStateChanged(auth, (user) => setTimeout(open, user ? 1200 : 0));
}
