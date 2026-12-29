// Opciones del chat: borrar mensajes y confirmaciones de lectura.
import { elements } from "../../nucleo/elementos.js";
import { getCurrentUser } from "../../nucleo/estado.js";
import {
  collection,
  db,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  serverTimestamp,
  setDoc,
} from "../../nucleo/supabase/index.js";
import { refreshConversationPreviews } from "./conversaciones.js";
import { removeChatFiles } from "../grupos/adjuntos.js";
import { chatState } from "./estado-chat.js";

function getChatId(friendId = chatState.chatWithUser) {
  const user = getCurrentUser();
  return user && friendId ? [user.uid, friendId].sort().join("_") : "";
}

export async function getChatSettings(friendId = chatState.chatWithUser) {
  const chatId = getChatId(friendId);
  if (!chatId) return {};
  const settingsSnap = await getDoc(doc(db, "chatSettings", chatId));
  return settingsSnap.exists() ? settingsSnap.data() : {};
}

export function renderChatOptions() {
  const container = document.getElementById("chatOptionsContainer");
  if (!container) return;
  container.innerHTML = "";
  const button = document.createElement("button");
  button.type = "button";
  button.className = "chat-options-button";
  button.textContent = "°°°";
  button.title = "Opciones del chat";
  button.setAttribute("aria-label", "Opciones del chat");
  const menu = document.createElement("div");
  menu.className = "chat-options-menu hidden";
  const deleteAll = document.createElement("button");
  deleteAll.type = "button";
  deleteAll.textContent = "Eliminar todo el chat";
  const receipts = document.createElement("button");
  receipts.type = "button";
  receipts.textContent = chatState.chatReadReceiptsDisabled
    ? "Activar confirmaciones de lectura"
    : "Desactivar confirmaciones de lectura";
  deleteAll.onclick = async () => {
    if (
      !getCurrentUser() ||
      !chatState.chatWithUser ||
      !confirm("¿Eliminar todos los mensajes de este chat?")
    )
      return;
    try {
      const messagesSnap = await getDocs(collection(db, "chats", getChatId(), "messages"));
      await removeChatFiles(...messagesSnap.docs.map((message) => message.data().filePath));
      await Promise.all(messagesSnap.docs.map((message) => deleteDoc(message.ref)));
      menu.classList.add("hidden");
      elements.chatMessages.innerHTML = "";
      refreshConversationPreviews();
    } catch (error) {
      alert("No se pudo eliminar el chat: " + error.message);
    }
  };
  receipts.onclick = async () => {
    try {
      chatState.chatReadReceiptsDisabled = !chatState.chatReadReceiptsDisabled;
      await setDoc(
        doc(db, "chatSettings", getChatId()),
        {
          readReceiptsDisabledFor: chatState.chatReadReceiptsDisabled ? getCurrentUser().uid : null,
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
      receipts.textContent = chatState.chatReadReceiptsDisabled
        ? "Activar confirmaciones de lectura"
        : "Desactivar confirmaciones de lectura";
      menu.classList.add("hidden");
    } catch (error) {
      chatState.chatReadReceiptsDisabled = !chatState.chatReadReceiptsDisabled;
      alert("No se pudo actualizar esta opción: " + error.message);
    }
  };
  menu.append(deleteAll, receipts);
  button.onclick = (event) => {
    event.stopPropagation();
    menu.classList.toggle("hidden");
  };
  container.append(button, menu);
  document.addEventListener("click", () => menu.classList.add("hidden"), { once: true });
}
