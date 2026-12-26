// Menú de un mensaje grupal: responder o eliminar.
import { arrayUnion, db, deleteField, doc, serverTimestamp, updateDoc } from "../../nucleo/supabase/index.js";
import { communityState } from "../comunidad/comun.js";
import { activeGroupChatId } from "./chat.js";

// Mantener presionado un mensaje abre un menú para eliminarlo (solo para mí o para todos).
const GROUP_LONG_PRESS_MS = 480;
let groupMessageMenu = null;
let suppressNextGroupClick = false;
export function closeGroupMessageMenu() {
  groupMessageMenu?.remove();
  groupMessageMenu = null;
  document.removeEventListener("keydown", onGroupMenuKey);
}

function onGroupMenuKey(event) {
  if (event.key === "Escape") closeGroupMessageMenu();
}

async function deleteGroupMessageForMe(groupId, messageId) {
  if (!communityState.activeUser) return;
  try {
    await updateDoc(doc(db, "campusGroups", groupId, "messages", messageId), {
      hiddenFor: arrayUnion(communityState.activeUser.uid),
    });
  } catch (error) {
    alert(`No se pudo eliminar el mensaje: ${error.message}`);
  }
}

async function deleteGroupMessageForAll(groupId, messageId, canDeleteForAll) {
  if (!communityState.activeUser) return;
  // Validación en cliente; las reglas de Supabase deben repetir esta comprobación.
  if (!canDeleteForAll)
    return alert("Solo el autor o un tutor verificado puede eliminar este mensaje para todos.");
  if (!confirm("¿Eliminar este mensaje para todos los integrantes?")) return;
  try {
    await updateDoc(doc(db, "campusGroups", groupId, "messages", messageId), {
      deletedForAll: true,
      deletedBy: communityState.activeUser.uid,
      deletedAt: serverTimestamp(),
      text: "",
      imageUrl: deleteField(),
      image: deleteField(),
      audioUrl: deleteField(),
      audio: deleteField(),
      voiceUrl: deleteField(),
    });
  } catch (error) {
    alert(`No se pudo eliminar el mensaje: ${error.message}`);
  }
}

function openGroupMessageMenu(messageId, ctx) {
  closeGroupMessageMenu();
  const data = ctx.renderedMessages.get(messageId);
  if (!data || !communityState.activeUser || ctx.groupId !== activeGroupChatId) return;
  const canDeleteForAll = data.authorId === communityState.activeUser.uid || ctx.canModerate();

  const backdrop = document.createElement("div");
  backdrop.className = "group-message-menu-backdrop";
  const card = document.createElement("div");
  card.className = "group-message-menu";
  card.setAttribute("role", "dialog");
  card.setAttribute("aria-label", "Opciones del mensaje");
  const title = document.createElement("p");
  title.className = "group-message-menu-title";
  title.textContent = "Opciones del mensaje";
  const forMe = document.createElement("button");
  forMe.type = "button";
  forMe.className = "group-message-menu-btn";
  forMe.dataset.action = "me";
  forMe.textContent = "Eliminar para mí";
  card.append(title, forMe);
  if (canDeleteForAll) {
    const forAll = document.createElement("button");
    forAll.type = "button";
    forAll.className = "group-message-menu-btn is-danger";
    forAll.dataset.action = "all";
    forAll.textContent = "Eliminar para todos";
    card.appendChild(forAll);
  }
  backdrop.appendChild(card);
  backdrop.addEventListener("click", (event) => {
    if (event.target === backdrop) return closeGroupMessageMenu();
    const action = event.target.closest("[data-action]")?.dataset.action;
    if (!action) return;
    closeGroupMessageMenu();
    if (action === "me") deleteGroupMessageForMe(ctx.groupId, messageId);
    if (action === "all") deleteGroupMessageForAll(ctx.groupId, messageId, canDeleteForAll);
  });
  document.body.appendChild(backdrop);
  groupMessageMenu = backdrop;
  document.addEventListener("keydown", onGroupMenuKey);
  forMe.focus();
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
    const row = event.target.closest(".group-chat-message[data-message-id]");
    if (!row || row.classList.contains("is-deleted") || !container.groupMessageContext) return;
    originX = event.clientX;
    originY = event.clientY;
    cancel();
    const messageId = row.dataset.messageId;
    timer = setTimeout(() => {
      timer = null;
      suppressNextGroupClick = true;
      setTimeout(() => {
        suppressNextGroupClick = false;
      }, 700);
      navigator.vibrate?.(12);
      openGroupMessageMenu(messageId, container.groupMessageContext);
    }, GROUP_LONG_PRESS_MS);
  });
  // Si el dedo se mueve (desplazamiento) se cancela la pulsación.
  container.addEventListener("pointermove", (event) => {
    if (timer && Math.hypot(event.clientX - originX, event.clientY - originY) > 10) cancel();
  });
  ["pointerup", "pointercancel", "pointerleave"].forEach((type) => container.addEventListener(type, cancel));
  container.addEventListener("scroll", cancel, { passive: true });
  container.addEventListener("contextmenu", (event) => {
    if (event.target.closest(".group-chat-message")) event.preventDefault();
  });
  // Evita que la pulsación prolongada dispare el clic de ver imagen o reproducir audio.
  container.addEventListener(
    "click",
    (event) => {
      if (!suppressNextGroupClick) return;
      suppressNextGroupClick = false;
      event.preventDefault();
      event.stopPropagation();
    },
    true,
  );
}
