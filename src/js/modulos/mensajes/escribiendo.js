// Indicador de "Escribiendo…".
import { $ } from "../../nucleo/dom.js";
import { collection, db, doc, onSnapshot, serverTimestamp, setDoc } from "../../nucleo/supabase/index.js";
import { communityState } from "../comunidad/comun.js";

export const escribiendoState = {
  unsubscribeTyping: null,
};

let typingWriteTimer = null;
let typingStopTimer = null;
let typingChatId = "";
// El indicador de escritura escucha el identificador de conversación que proporciona el módulo principal del chat.
// Escucha el estado de escritura de la conversación activa y descarta indicadores vencidos.
function watchTyping(chatId) {
  clearTimeout(typingWriteTimer);
  clearTimeout(typingStopTimer);
  if (escribiendoState.unsubscribeTyping) escribiendoState.unsubscribeTyping();
  escribiendoState.unsubscribeTyping = null;
  const previousChatId = typingChatId;
  if (previousChatId && previousChatId !== chatId && communityState.activeUser) {
    setDoc(
      doc(db, "chats", previousChatId, "typing", communityState.activeUser.uid),
      { typing: false, updatedAt: serverTimestamp() },
      { merge: true },
    ).catch(() => {});
  }
  typingChatId = chatId || "";
  const header = $("chatWithName");
  let indicator = $("typingIndicator");
  if (!indicator && header) {
    indicator = document.createElement("small");
    indicator.id = "typingIndicator";
    indicator.className = "typing-indicator";
    header.insertAdjacentElement("afterend", indicator);
  }
  if (indicator) indicator.textContent = "";
  if (!typingChatId || !communityState.activeUser) return;
  escribiendoState.unsubscribeTyping = onSnapshot(
    collection(db, "chats", typingChatId, "typing"),
    (snapshot) => {
      const now = Date.now();
      const someoneTyping = snapshot.docs.some(
        (item) =>
          item.id !== communityState.activeUser.uid &&
          item.data().typing === true &&
          item.data().updatedAt?.toMillis?.() > now - 8000,
      );
      if (indicator) indicator.textContent = someoneTyping ? "Escribiendo…" : "";
    },
  );
}

const chatWindow = $("chatWindow");

export function iniciarEscribiendo() {
  if (chatWindow)
    new MutationObserver(() => watchTyping(chatWindow.dataset.chatId || "")).observe(chatWindow, {
      attributes: true,
      attributeFilter: ["data-chat-id"],
    });
  $("chatInput")?.addEventListener("input", () => {
    if (!communityState.activeUser || !typingChatId) return;
    clearTimeout(typingWriteTimer);
    clearTimeout(typingStopTimer);
    typingWriteTimer = setTimeout(() => {
      setDoc(
        doc(db, "chats", typingChatId, "typing", communityState.activeUser.uid),
        {
          typing: true,
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      ).catch(() => {});
    }, 250);
    typingStopTimer = setTimeout(() => {
      setDoc(
        doc(db, "chats", typingChatId, "typing", communityState.activeUser.uid),
        {
          typing: false,
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      ).catch(() => {});
    }, 1800);
  });
  window.addEventListener("beforeunload", () => {
    if (communityState.activeUser && typingChatId)
      setDoc(
        doc(db, "chats", typingChatId, "typing", communityState.activeUser.uid),
        { typing: false, updatedAt: serverTimestamp() },
        { merge: true },
      ).catch(() => {});
  });
}
