// Abre una conversación y muestra sus mensajes en tiempo real.
import { activateTab, previousTab } from "../../interfaz/navegacion.js";
import { elements } from "../../nucleo/elementos.js";
import { getCurrentUser } from "../../nucleo/estado.js";
import { collection, db, doc, limit, onSnapshot, orderBy, query } from "../../nucleo/supabase/index.js";
import { formatReadTimestamp } from "../../nucleo/utilidades.js";
import { bindGroupMessageGestures } from "../grupos/menu-mensaje.js";
import { markMessagesAsRead } from "./enviar.js";
import { setupVoiceRecorder } from "./grabadora.js";
import { createMessageBubble } from "./burbuja.js";
import { getChatSettings, renderChatOptions } from "./opciones-chat.js";
import { refreshSharedPanel } from "./compartidos.js";
import { CHAT_PAGE_SIZE, chatState } from "./estado-chat.js";
import { applyChatBackground } from "./fondo-chat.js";
import { closeChatPanel } from "./panel-chat.js";

// Chat functions with animations for read messages and read timestamp display
// Chat functions with animations for read messages and read timestamp display
export function clearChatMessages() {
  chatState.chatOpenGeneration++;
  closeChatPanel();
  elements.chatMessages.innerHTML = "";
  if (elements.chatWindow) elements.chatWindow.dataset.chatId = "";
  elements.messagesSection?.classList.remove("messages-chat-open");
  const chatOptions = document.getElementById("chatOptionsContainer");
  if (chatOptions) chatOptions.innerHTML = "";
  const mobileBackButton = document.getElementById("mobileChatBackBtn");
  if (mobileBackButton) mobileBackButton.remove();
  elements.chatWindow.hidden = true;
  elements.usersInMessages.style.display = "flex";
  chatState.chatImageData = null;
  elements.chatImagePreview.style.display = "none";
  elements.chatImagePreview.src = "";
  elements.chatImageClearBtn.style.display = "none";
  elements.chatImageInput.value = "";
  elements.chatForm.classList.remove("has-image");
  chatState.filePicker?.clear();
}

export async function openChat(name, friendId) {
  if (!getCurrentUser()) return;
  const openGeneration = ++chatState.chatOpenGeneration;
  chatState.chatWithUser = friendId;
  const chatSettings = await getChatSettings(friendId);
  if (
    openGeneration !== chatState.chatOpenGeneration ||
    !getCurrentUser() ||
    chatState.chatWithUser !== friendId
  )
    return;
  chatState.chatReadReceiptsDisabled = chatSettings.readReceiptsDisabledFor === getCurrentUser().uid;
  closeChatPanel();
  applyChatBackground(chatSettings);
  elements.chatWithName.textContent = name;
  elements.chatWithName.dataset.profileUserId = friendId;
  elements.chatWithName.title = name;
  renderChatOptions();

  // En móviles se muestra solo el chat; este botón permite regresar a la lista.
  const existingMobileBackButton = document.getElementById("mobileChatBackBtn");
  if (existingMobileBackButton) existingMobileBackButton.remove();
  const mobileBackButton = document.createElement("button");
  mobileBackButton.id = "mobileChatBackBtn";
  mobileBackButton.type = "button";
  mobileBackButton.className = "mobile-chat-back-button";
  mobileBackButton.textContent = "← ";
  mobileBackButton.setAttribute("aria-label", "Volver a la lista de conversaciones");
  mobileBackButton.onclick = () => {
    if (chatState.unsubscribeMessages) {
      chatState.unsubscribeMessages();
      chatState.unsubscribeMessages = null;
    }
    chatState.chatWithUser = null;
    elements.chatWindow.hidden = true;
    elements.messagesSection?.classList.remove("messages-chat-open");
    elements.usersInMessages.style.display = "flex";
    mobileBackButton.remove();
    clearChatMessages();
  };
  // El botón de volver va dentro de la cabecera, junto al nombre (fila compacta en celular).
  elements.chatWithName.before(mobileBackButton);
  elements.chatWindow.hidden = false;
  elements.messagesSection?.classList.add("messages-chat-open");
  // En móvil se oculta la lista mientras se conversa; en escritorio permanece visible.
  elements.usersInMessages.style.display = "flex";
  elements.chatMessages.innerHTML = "";
  elements.messagesSection.classList.remove("hidden");

  if (chatState.unsubscribeMessages) {
    chatState.unsubscribeMessages();
    chatState.unsubscribeMessages = null;
  }

  const chatId = [getCurrentUser().uid, friendId].sort().join("_");
  elements.chatWindow.dataset.chatId = chatId;
  const messagesCol = collection(db, "chats", chatId, "messages");

  setupVoiceRecorder();

  if (chatState.chatPagedFriendId !== friendId) {
    chatState.chatPagedFriendId = friendId;
    chatState.filePicker?.clear();
    chatState.chatMessageLimit = CHAT_PAGE_SIZE;
  }
  chatState.unsubscribeMessages = onSnapshot(
    query(messagesCol, orderBy("timestamp", "desc"), limit(chatState.chatMessageLimit)),
    (snapshot) => {
      elements.chatMessages.innerHTML = "";
      const chatFragment = document.createDocumentFragment();
      if (snapshot.size >= chatState.chatMessageLimit) {
        const olderButton = document.createElement("button");
        olderButton.type = "button";
        olderButton.className = "load-more-button";
        olderButton.textContent = "Cargar mensajes anteriores";
        olderButton.style.cssText = "display:block;margin:0 auto 10px;padding:6px 12px;";
        olderButton.onclick = () => {
          chatState.chatMessageLimit += CHAT_PAGE_SIZE;
          openChat(elements.chatWithName.textContent, chatState.chatWithUser);
        };
        chatFragment.appendChild(olderButton);
      }
      elements.chatMessages.messageMenu = {
        messages: new Map(snapshot.docs.map((item) => [item.id, item.data()])),
        refOf: (id) => doc(db, "chats", chatId, "messages", id),
        isOpen: () => chatState.chatWithUser === friendId,
        details: (msg) => `Enviado: ${formatReadTimestamp(msg.timestamp)}`,
        erase: true,
      };
      // La consulta es descendente para paginar; se muestra en orden cronológico.
      snapshot.docs
        .slice()
        .reverse()
        .forEach((docSnap) => {
          const msg = docSnap.data();
          if (msg.hiddenFor?.includes(getCurrentUser()?.uid)) return;
          chatFragment.appendChild(createMessageBubble(docSnap.id, msg));
        });
      elements.chatMessages.appendChild(chatFragment);
      elements.chatMessages.scrollTop = elements.chatMessages.scrollHeight;
      refreshSharedPanel();
    },
  );

  // Marca mensajes leídos solo si esta persona no desactivó sus confirmaciones.
  if (!chatState.chatReadReceiptsDisabled) {
    await markMessagesAsRead(chatId, friendId);
  }
}

export function iniciarChat() {
  // Puente para online-fab.js: abre el chat individual desde el panel de personas en línea.
  window.ConectaOpenChat = (name, friendId) => {
    activateTab("messages");
    openChat(name, friendId);
  };
  bindGroupMessageGestures(elements.chatMessages);
  if (elements.closeChatBtn) {
    elements.closeChatBtn.onclick = () => {
      clearChatMessages();
      chatState.chatWithUser = null;
      activateTab(previousTab || "home");
    };
  }
}
