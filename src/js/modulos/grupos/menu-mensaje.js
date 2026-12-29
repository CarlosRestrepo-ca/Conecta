// Menú de un mensaje, igual en grupos, CIPAS y chats privados: copiar o eliminar.
import {
  arrayUnion,
  auth,
  deleteDoc,
  deleteField,
  serverTimestamp,
  updateDoc,
} from "../../nucleo/supabase/index.js";
import { removeChatFiles } from "./adjuntos.js";

// Cada chat guarda en container.messageMenu lo que el menú necesita:
//   messages: Map de id a datos · refOf(id): documento · isOpen(): si el chat sigue abierto
//   canModerate(): si puede borrar mensajes ajenos · erase: borra el documento en vez de dejar un aviso
//   details(data): texto extra, como la hora de envío
const LONG_PRESS_MS = 480;
let openMenu = null;
let suppressNextClick = false;
export function closeGroupMessageMenu() {
  openMenu?.remove();
  openMenu = null;
  document.removeEventListener("keydown", onMenuKey);
}

function onMenuKey(event) {
  if (event.key === "Escape") closeGroupMessageMenu();
}

async function deleteForMe(ref) {
  try {
    await updateDoc(ref, { hiddenFor: arrayUnion(auth.currentUser.uid) });
  } catch (error) {
    alert(`No se pudo eliminar el mensaje: ${error.message}`);
  }
}

async function deleteForAll(ref, data, erase) {
  if (!confirm("¿Eliminar este mensaje para todos?")) return;
  try {
    // El archivo se borra primero: después ya nadie tendría permiso para encontrarlo.
    await removeChatFiles(data.filePath);
    if (erase) {
      await deleteDoc(ref);
      return;
    }
    await updateDoc(ref, {
      deletedForAll: true,
      deletedBy: auth.currentUser.uid,
      deletedAt: serverTimestamp(),
      text: "",
      imageUrl: deleteField(),
      image: deleteField(),
      audioUrl: deleteField(),
      audio: deleteField(),
      voiceUrl: deleteField(),
      filePath: deleteField(),
      fileName: deleteField(),
      fileSize: deleteField(),
    });
  } catch (error) {
    alert(`No se pudo eliminar el mensaje: ${error.message}`);
  }
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    prompt("Copia el texto:", text);
  }
}

function showMenu(messageId, menu) {
  closeGroupMessageMenu();
  const data = menu.messages.get(messageId);
  const uid = auth.currentUser?.uid;
  if (!data || !uid || !menu.isOpen()) return;
  const text = data.text || data.message;
  const mine = (data.authorId || data.uid || data.sender) === uid;

  const backdrop = document.createElement("div");
  backdrop.className = "group-message-menu-backdrop";
  const card = document.createElement("div");
  card.className = "group-message-menu";
  card.setAttribute("role", "dialog");
  card.setAttribute("aria-label", "Opciones del mensaje");
  const title = document.createElement("p");
  title.className = "group-message-menu-title";
  title.textContent = menu.details?.(data) || "Opciones del mensaje";
  card.append(title);
  const addOption = (label, action, danger = false) => {
    const option = document.createElement("button");
    option.type = "button";
    option.className = `group-message-menu-btn${danger ? " is-danger" : ""}`;
    option.textContent = label;
    option.addEventListener("click", () => {
      closeGroupMessageMenu();
      action();
    });
    card.append(option);
  };
  if (text) addOption("Copiar texto", () => copyText(text));
  addOption("Eliminar para mí", () => deleteForMe(menu.refOf(messageId)));
  // Las reglas de Supabase repiten esta comprobación.
  if (mine || menu.canModerate?.())
    addOption("Eliminar para todos", () => deleteForAll(menu.refOf(messageId), data, menu.erase), true);
  backdrop.appendChild(card);
  backdrop.addEventListener("click", (event) => {
    if (event.target === backdrop) closeGroupMessageMenu();
  });
  document.body.appendChild(backdrop);
  openMenu = backdrop;
  document.addEventListener("keydown", onMenuKey);
  card.querySelector("button").focus();
}

// Botón visible en cada mensaje: abre el mismo menú que mantener presionado.
export function createMoreButton(messageId, container) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "group-message-more";
  button.setAttribute("aria-label", "Opciones del mensaje");
  button.textContent = "⋮";
  button.addEventListener("click", () => showMenu(messageId, container.messageMenu));
  return button;
}

export function bindGroupMessageGestures(container) {
  if (container.dataset.gesturesBound) return;
  container.dataset.gesturesBound = "true";
  let timer = null;
  let originX = 0;
  let originY = 0;
  const cancel = () => {
    clearTimeout(timer);
    timer = null;
  };
  container.addEventListener("pointerdown", (event) => {
    if (!event.isPrimary || event.button > 0) return;
    // No iniciar la pulsación sobre controles nativos (audio, botones, enlaces).
    if (event.target.closest("audio, video, a, button, input, textarea")) return;
    const row = event.target.closest("[data-message-id]");
    if (!row || row.classList.contains("is-deleted") || !container.messageMenu) return;
    originX = event.clientX;
    originY = event.clientY;
    cancel();
    const messageId = row.dataset.messageId;
    timer = setTimeout(() => {
      timer = null;
      suppressNextClick = true;
      setTimeout(() => {
        suppressNextClick = false;
      }, 700);
      navigator.vibrate?.(12);
      showMenu(messageId, container.messageMenu);
    }, LONG_PRESS_MS);
  });
  // Si el dedo se mueve (desplazamiento) se cancela la pulsación.
  container.addEventListener("pointermove", (event) => {
    if (timer && Math.hypot(event.clientX - originX, event.clientY - originY) > 10) cancel();
  });
  ["pointerup", "pointercancel", "pointerleave"].forEach((type) => container.addEventListener(type, cancel));
  container.addEventListener("scroll", cancel, { passive: true });
  container.addEventListener("contextmenu", (event) => {
    if (event.target.closest("[data-message-id]") && !event.target.closest("a")) event.preventDefault();
  });
  // Evita que la pulsación prolongada dispare el clic de ver imagen o reproducir audio.
  container.addEventListener(
    "click",
    (event) => {
      if (!suppressNextClick) return;
      suppressNextClick = false;
      event.preventDefault();
      event.stopPropagation();
    },
    true,
  );
}
