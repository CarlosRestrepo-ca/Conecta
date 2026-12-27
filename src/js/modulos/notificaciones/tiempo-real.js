// Actualiza las notificaciones cuando ocurre algo nuevo.
import { getCurrentUser } from "../../nucleo/estado.js";
import {
  collection,
  db,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  where,
} from "../../nucleo/supabase/index.js";
import { syncNotificationsWithDatabase } from "./notificaciones.js";

export const tiempoRealState = {
  realtimeNotificationBaselineReady: false,
};

let notificationRealtimeUnsubscribers = [];
let notificationCommentUnsubscribers = new Map();
let notificationRefreshTimer = null;
let notificationRealtimeUserId = null;
let notificationRealtimePostIds = new Set();
// Escucha solicitudes, reacciones y comentarios en Supabase sin depender de abrir la pestaña.
export function stopRealtimeNotificationListeners() {
  notificationRealtimeUnsubscribers.forEach((unsubscribe) => unsubscribe());
  notificationRealtimeUnsubscribers = [];
  notificationCommentUnsubscribers.forEach((unsubscribe) => unsubscribe());
  notificationCommentUnsubscribers.clear();
  notificationRealtimePostIds.clear();
  clearTimeout(notificationRefreshTimer);
  notificationRealtimeUserId = null;
}

function scheduleRealtimeNotificationSync() {
  clearTimeout(notificationRefreshTimer);
  notificationRefreshTimer = setTimeout(async () => {
    if (!getCurrentUser()) return;
    await syncNotificationsWithDatabase();
  }, 180);
}

export function startRealtimeNotificationListeners() {
  const sessionUser = getCurrentUser();
  if (!sessionUser || notificationRealtimeUserId === sessionUser.uid) return;
  stopRealtimeNotificationListeners();
  notificationRealtimeUserId = sessionUser.uid;
  tiempoRealState.realtimeNotificationBaselineReady = false;
  const listeningUid = sessionUser.uid;
  // De la propia cuenta solo interesan las solicitudes: el resto (como la presencia) cambia a menudo.
  let knownRequests = null;
  notificationRealtimeUnsubscribers.push(
    onSnapshot(doc(db, "users", listeningUid), (snapshot) => {
      const requests = JSON.stringify(snapshot.data()?.friendRequests || []);
      if (requests === knownRequests) return;
      knownRequests = requests;
      scheduleRealtimeNotificationSync();
    }),
  );
  // Menciones y respuestas llegan como documentos en notifications: escuchar en tiempo real.
  notificationRealtimeUnsubscribers.push(
    onSnapshot(
      query(
        collection(db, "notifications"),
        where("userId", "==", listeningUid),
        orderBy("createdAt", "desc"),
        limit(50),
      ),
      scheduleRealtimeNotificationSync,
    ),
  );
  notificationRealtimeUnsubscribers.push(
    onSnapshot(
      query(
        collection(db, "posts"),
        where("authorId", "==", listeningUid),
        orderBy("timestamp", "desc"),
        limit(20),
      ),
      (snapshot) => {
        const currentPostIds = new Set(snapshot.docs.map((postDoc) => postDoc.id));
        notificationCommentUnsubscribers.forEach((unsubscribe, postId) => {
          if (!currentPostIds.has(postId)) {
            unsubscribe();
            notificationCommentUnsubscribers.delete(postId);
          }
        });
        currentPostIds.forEach((postId) => {
          if (!notificationCommentUnsubscribers.has(postId)) {
            const commentsRef = collection(db, "posts", postId, "comments");
            notificationCommentUnsubscribers.set(
              postId,
              onSnapshot(commentsRef, scheduleRealtimeNotificationSync),
            );
          }
        });
        notificationRealtimePostIds = currentPostIds;
        scheduleRealtimeNotificationSync();
      },
    ),
  );
}
