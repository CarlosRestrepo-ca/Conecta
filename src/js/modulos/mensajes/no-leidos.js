// Contador general de mensajes sin leer.
import { elements } from "../../nucleo/elementos.js";
import { playNotificationSound } from "../../interfaz/sonido.js";
import { getCurrentUser } from "../../nucleo/estado.js";
import { collection, db, doc, onSnapshot, query, where } from "../../nucleo/supabase/index.js";
import { conversacionesState } from "./conversaciones.js";

// Final del bloque de notificaciones

// --- NUEVO: Manejo del badge de mensajes sin leer en el botón de mensajes ---
const messageBadge = document.createElement("span");
export function setMessagesBadge(n) {
  if (n > 0) {
    messageBadge.textContent = n;
    messageBadge.classList.remove("hidden");
  } else {
    messageBadge.classList.add("hidden");
  }
}

export const noLeidosState = {
  // Variable cache para almacenar por usuario el número de mensajes sin leer para que se use en renderUsers
  cachedUnreadMessagesPerUser: {},
};

let unreadMessageUserUnsubscribe = null;
const unreadMessageSubscriptions = new Map();
const unreadMessageCounts = {};
let unreadMessageListenerUserId = null;
function updateGlobalUnreadMessageBadge() {
  const total = Object.values(unreadMessageCounts).reduce((sum, count) => sum + count, 0);
  setMessagesBadge(total);
  noLeidosState.cachedUnreadMessagesPerUser = { ...unreadMessageCounts };
}

export function stopUnreadMessageListeners() {
  unreadMessageUserUnsubscribe?.();
  unreadMessageUserUnsubscribe = null;
  unreadMessageSubscriptions.forEach((unsubscribe) => unsubscribe());
  unreadMessageSubscriptions.clear();
  Object.keys(unreadMessageCounts).forEach((uid) => delete unreadMessageCounts[uid]);
  unreadMessageListenerUserId = null;
  noLeidosState.cachedUnreadMessagesPerUser = {};
  setMessagesBadge(0);
  if (
    typeof conversacionesState.unsubscribeUnreadMessagesListeners !== "undefined" &&
    conversacionesState.unsubscribeUnreadMessagesListeners
  ) {
    conversacionesState.unsubscribeUnreadMessagesListeners.forEach((unsubscribe) => unsubscribe());
    conversacionesState.unsubscribeUnreadMessagesListeners = null;
  }
}

export function startUnreadMessageListeners() {
  const sessionUser = getCurrentUser();
  if (!sessionUser || unreadMessageListenerUserId === sessionUser.uid) return;
  stopUnreadMessageListeners();
  unreadMessageListenerUserId = sessionUser.uid;
  const listeningUid = sessionUser.uid;
  unreadMessageUserUnsubscribe = onSnapshot(doc(db, "users", listeningUid), (userSnap) => {
    if (!userSnap.exists() || getCurrentUser()?.uid !== listeningUid) return;
    const friends = new Set((userSnap.data().friends || []).filter((uid) => uid && uid !== listeningUid));
    unreadMessageSubscriptions.forEach((unsubscribe, friendId) => {
      if (!friends.has(friendId)) {
        unsubscribe();
        unreadMessageSubscriptions.delete(friendId);
        delete unreadMessageCounts[friendId];
      }
    });
    friends.forEach((friendId) => {
      if (unreadMessageSubscriptions.has(friendId)) return;
      const chatId = [listeningUid, friendId].sort().join("_");
      const unreadQuery = query(
        collection(db, "chats", chatId, "messages"),
        where("sender", "==", friendId),
        where("read", "==", false),
      );
      let initialSnapshot = true;
      const unsubscribe = onSnapshot(unreadQuery, (snapshot) => {
        if (getCurrentUser()?.uid !== listeningUid) return;
        if (!initialSnapshot && snapshot.docChanges().some((change) => change.type === "added")) {
          playNotificationSound();
        }
        initialSnapshot = false;
        unreadMessageCounts[friendId] = snapshot.size;
        updateGlobalUnreadMessageBadge();
      });
      unreadMessageSubscriptions.set(friendId, unsubscribe);
    });
    updateGlobalUnreadMessageBadge();
  });
}

export function iniciarNoLeidos() {
  messageBadge.className = "badge hidden";
  elements.btnMessages.appendChild(messageBadge);
}
