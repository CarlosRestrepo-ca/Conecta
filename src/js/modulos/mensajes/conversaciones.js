// Lista de conversaciones con vista previa y mensajes sin leer.
import { updateLogoBadge } from "../../interfaz/logo.js";
import { elements } from "../../nucleo/elementos.js";
import { getCurrentUser } from "../../nucleo/estado.js";
import { normalizeSearchText } from "../../nucleo/utilidades.js";
import {
  collection,
  db,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  where,
} from "../../nucleo/supabase/index.js";
import { renderDisplayName } from "../perfil/insignias.js";
import { openChat } from "./chat.js";
import { noLeidosState, setMessagesBadge } from "./no-leidos.js";
import { chatState } from "./estado-chat.js";

// Añade bajo cada contacto el contenido del mensaje más reciente de su conversación.
export async function refreshConversationPreviews() {
  const sessionUser = getCurrentUser();
  if (!sessionUser || !elements.usersInMessages) return;

  try {
    const ownSnap = await getDoc(doc(db, "users", sessionUser.uid));
    const ownData = ownSnap.exists() ? ownSnap.data() : {};
    const friendIds = [...new Set(ownData.friends || [])].filter((uid) => uid !== sessionUser.uid);
    const people = await Promise.all(
      friendIds.map(async (uid) => {
        const snap = await getDoc(doc(db, "users", uid));
        return { uid, data: snap.exists() ? snap.data() : {} };
      }),
    );

    const buttons = [...elements.usersInMessages.querySelectorAll("button")];
    for (const button of buttons) {
      if (button.querySelector(".conversation-preview")) continue;
      const buttonText = normalizeSearchText(button.textContent);
      const person = people.find(
        ({ uid, data }) =>
          button.dataset.uid === uid ||
          buttonText.includes(normalizeSearchText(data.profile?.name || data.username)),
      );
      if (!person) continue;

      const chatId = [sessionUser.uid, person.uid].sort().join("_");
      const messagesSnap = await getDocs(
        query(collection(db, "chats", chatId, "messages"), orderBy("timestamp", "desc"), limit(1)),
      );
      const lastMessage = messagesSnap.docs[0]?.data();
      const preview = document.createElement("span");
      preview.className = "conversation-preview";
      preview.textContent = lastMessage
        ? `${lastMessage.sender === sessionUser.uid ? "Tú: " : ""}${lastMessage.message || (lastMessage.image ? "📷 Imagen" : "Mensaje")}`
        : "Sin mensajes aún";
      button.appendChild(preview);
    }
  } catch (error) {
    console.warn("No se pudieron cargar las vistas previas de mensajes:", error);
  }
}

// Obtiene el último mensaje para ordenar y mostrar la vista previa.
async function getLastMessageData(friendId) {
  const sessionUser = getCurrentUser();
  if (!sessionUser) return null;
  try {
    const chatId = [sessionUser.uid, friendId].sort().join("_");
    const messagesSnap = await getDocs(
      query(collection(db, "chats", chatId, "messages"), orderBy("timestamp", "desc"), limit(1)),
    );
    return messagesSnap.empty ? null : messagesSnap.docs[0].data();
  } catch {
    return null;
  }
}

function getConversationPreview(message) {
  if (!message) return "Sin mensajes aún";
  const content =
    message.message || (message.image ? "📷 Imagen" : message.audio ? "🎤 Nota de voz" : "Mensaje");
  return `${message.sender === getCurrentUser()?.uid ? "Tú: " : ""}${content}`;
}

// Cada render recibe un id; solo el más reciente escribe en la lista, así las pulsaciones repetidas no duplican conversaciones.
let conversationsRenderId = 0;
// Botón de una conversación: nombre, vista previa, estado y mensajes sin leer.
function createConversationButton(friendId, userData, lastMessage) {
  const name = userData.profile?.name || userData.username;

  const btn = document.createElement("button");
  btn.dataset.uid = friendId;
  btn.title = `Abrir chat con ${name}`;
  btn.style.whiteSpace = "nowrap";
  btn.style.fontWeight = "600";
  btn.style.marginBottom = "8px";
  btn.style.backgroundColor = "#d0e2ff";
  btn.style.color = "#2176FF";
  btn.style.border = "1px solid #2176FF";
  btn.style.borderRadius = "12px";
  btn.style.padding = "10px 20px";
  btn.style.cursor = "pointer";
  btn.style.userSelect = "none";
  btn.style.display = "flex";
  btn.style.alignItems = "center";
  btn.style.justifyContent = "space-between";
  btn.style.boxShadow = "0 2px 5px rgba(33, 118, 255, 0.2)";
  btn.style.transition = "background-color 0.3s ease";

  btn.onmouseenter = () => {
    btn.style.backgroundColor = "#2176FF";
    btn.style.color = "white";
    btn.style.boxShadow = "0 4px 15px rgba(33, 118, 255, 0.5)";
  };
  btn.onmouseleave = () => {
    btn.style.backgroundColor = "#d0e2ff";
    btn.style.color = "#2176FF";
    btn.style.boxShadow = "0 2px 5px rgba(33, 118, 255, 0.2)";
  };

  // Nombre horizontal, icono de verificación al final y vista previa debajo.
  const personHeader = document.createElement("span");
  personHeader.className = "conversation-person-header";
  personHeader.dataset.profileUserId = friendId;
  renderDisplayName(personHeader, name);

  const preview = document.createElement("span");
  preview.className = "conversation-preview";
  preview.textContent = getConversationPreview(lastMessage);

  const status = document.createElement("span");
  status.className = "conversation-status";
  if (userData.activeStatus !== false) {
    status.classList.add(userData.online ? "online" : "offline");
    status.title = userData.online ? "Activo" : "No activo";
    status.setAttribute("aria-label", userData.online ? "Activo" : "No activo");
  } else {
    status.classList.add("status-hidden");
    status.setAttribute("aria-hidden", "true");
  }

  const conversationText = document.createElement("span");
  conversationText.className = "conversation-text";
  conversationText.append(personHeader, preview);
  btn.append(status, conversationText);

  // Badge icono para mensajes no leídos
  const badgeSpan = document.createElement("span");
  badgeSpan.className = "badge hidden";
  badgeSpan.style.marginLeft = "10px";
  badgeSpan.style.minWidth = "24px";
  badgeSpan.style.textAlign = "center";
  badgeSpan.style.fontSize = "14px";
  badgeSpan.style.fontWeight = "700";
  badgeSpan.style.backgroundColor = "#e63946";
  badgeSpan.style.color = "white";
  badgeSpan.style.borderRadius = "12px";
  badgeSpan.style.padding = "2px 8px";
  badgeSpan.style.userSelect = "none";
  btn.appendChild(badgeSpan);

  // Configurar badge inicial desde cache
  const initialUnread = noLeidosState.cachedUnreadMessagesPerUser[friendId] || 0;
  updateUserButtonBadge(friendId, initialUnread, btn);

  btn.onclick = () => {
    openChat(name, friendId);
  };

  return btn;
}

// Actualiza el contador de mensajes sin leer de una conversación.
function updateUserButtonBadge(friendId, count, btnToUpdate) {
  const btn =
    btnToUpdate || elements.usersInMessages.querySelector(`button[data-uid="${CSS.escape(friendId)}"]`);
  const badge = btn?.querySelector(".badge");
  if (!badge) return;
  badge.textContent = count > 0 ? count : "";
  badge.classList.toggle("hidden", !(count > 0));
  noLeidosState.cachedUnreadMessagesPerUser[friendId] = count;
}

export async function renderConversations() {
  if (!elements.usersInMessages) return;
  const renderId = ++conversationsRenderId;
  if (!getCurrentUser()) {
    elements.usersInMessages.textContent = "Inicia sesión para ver tus conversaciones.";
    return;
  }
  if (chatState.unsubscribeMessages) {
    chatState.unsubscribeMessages();
    chatState.unsubscribeMessages = null;
  }
  elements.chatWindow.hidden = true;
  elements.usersInMessages.style.display = "flex";
  elements.usersInMessages.replaceChildren();
  try {
    const usersSnap = await getDocs(collection(db, "users"));
    const currentUserDoc = await getDoc(doc(db, "users", getCurrentUser().uid));
    if (!currentUserDoc.exists()) {
      elements.usersInMessages.textContent = "No se encontró tu perfil de usuario.";
      return;
    }
    const currentUserData = currentUserDoc.data();
    const blockedUsers = new Set(currentUserData.blockedUsers || []);
    const friends = (currentUserData.friends || []).filter((friendId) => !blockedUsers.has(friendId));

    if (friends.length === 0) {
      const noFriendsMsg = document.createElement("p");
      noFriendsMsg.textContent = "No tienes amigos agregados para chatear.";
      noFriendsMsg.style.textAlign = "center";
      noFriendsMsg.style.color = "#888";
      elements.usersInMessages.appendChild(noFriendsMsg);
      return;
    }

    // Obtener el último mensaje para ordenar y mostrarlo debajo del nombre.
    const friendsWithLastMsg = await Promise.all(
      friends.map(async (friendId) => {
        const lastMessage = await getLastMessageData(friendId);
        return {
          friendId,
          lastMessage,
          lastTimestamp: lastMessage?.timestamp?.toMillis?.() || 0,
        };
      }),
    );

    // Si llegó otro render mientras esperábamos Supabase, este resultado queda obsoleto.
    if (renderId !== conversationsRenderId) return;

    friendsWithLastMsg.sort((a, b) => b.lastTimestamp - a.lastTimestamp);

    // Cache the unread counts para actualizar badges
    const unreadCounts = {};

    // Setup real-time listener para mensajes no leídos por amigo
    const unsubscribers = [];
    for (const friendData of friendsWithLastMsg) {
      const friendId = friendData.friendId;
      const chatId = [getCurrentUser().uid, friendId].sort().join("_");
      const messagesCol = collection(db, "chats", chatId, "messages");
      const unreadQ = query(messagesCol, where("sender", "==", friendId), where("read", "==", false));

      const unsubscribeUnread = onSnapshot(unreadQ, (snapshot) => {
        unreadCounts[friendId] = snapshot.size;
        updateUserButtonBadge(friendId, unreadCounts[friendId]);
        updateMessagesBadgeSum(unreadCounts);
      });
      unsubscribers.push(unsubscribeUnread);
    }

    if (conversacionesState.unsubscribeUnreadMessagesListeners) {
      conversacionesState.unsubscribeUnreadMessagesListeners.forEach((f) => f());
    }
    conversacionesState.unsubscribeUnreadMessagesListeners = unsubscribers;

    // Render user buttons para conversaciones recientes con orden y estilos mejorados
    for (const friendData of friendsWithLastMsg) {
      const friendId = friendData.friendId;
      const userDoc = usersSnap.docs.find((d) => d.id === friendId);
      if (!userDoc) continue;
      const btn = createConversationButton(friendId, userDoc.data(), friendData.lastMessage);
      elements.usersInMessages.appendChild(btn);
    }

    // Update total messages badge on btnMessages from unreadCounts sum
    function updateMessagesBadgeSum(unreadCounts) {
      const total = Object.values(unreadCounts).reduce((acc, val) => acc + val, 0);
      setMessagesBadge(total);
      noLeidosState.cachedUnreadMessagesPerUser = { ...unreadCounts };
      updateLogoBadge();
    }
  } catch (error) {
    console.error("Error cargando conversaciones:", error);
    elements.usersInMessages.textContent =
      "No se pudieron cargar las conversaciones. Comprueba tu conexión e inténtalo de nuevo.";
  }
}

export const conversacionesState = {
  // Store unsubscribe functions for unread message listeners on friends, to clean up on re-render
  unsubscribeUnreadMessagesListeners: null,
};
