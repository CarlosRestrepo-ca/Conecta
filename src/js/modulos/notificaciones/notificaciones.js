// Reúne y muestra las notificaciones.
import { getUserName } from "../../nucleo/usuarios.js";
import { activateTab } from "../../interfaz/navegacion.js";
import { elements } from "../../nucleo/elementos.js";
import { playNotificationSound } from "../../interfaz/sonido.js";
import { getCurrentUser } from "../../nucleo/estado.js";
import {
  collection,
  db,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  where,
} from "../../nucleo/supabase/index.js";
import { openChat } from "../mensajes/chat.js";
import { acceptFriendRequestFromNotif } from "../amigos/solicitudes.js";
import { abrirFelicitacion } from "../cumpleanos/cartas.js";
import { goToPost } from "../publicaciones/enlace-directo.js";
import {
  loadNotificationsFromStorage,
  loadRemoteNotificationReadState,
  markNotificationViewedLocal,
  saveNotificationsToStorage,
  saveRemoteNotificationReadState,
} from "./almacen.js";
import { tiempoRealState } from "./tiempo-real.js";

// INICIO BLOQUE DE NOTIFICACIONES
// Variables de caché local de notificaciones
export let notificationsCache = [];
// Actualizar e integrar notificaciones de Supabase con las almacenadas localmente
export async function syncNotificationsWithDatabase() {
  if (!getCurrentUser()) return;
  // Captura el usuario al inicio: durante los await la sesión puede cerrarse.
  const uid = getCurrentUser().uid;
  const isStale = () => !getCurrentUser() || getCurrentUser().uid !== uid;

  try {
    const latestNotifs = [];

    // Obtén notificaciones desde Supabase (reacciones, comentarios, solicitudes amistad)
    // (Adaptar según tu app, similar a tu código original)

    const postsCol = collection(db, "posts");
    // Limita la sincronización al historial reciente para evitar recorridos sin tope.
    const userPostsQ = query(postsCol, where("authorId", "==", uid), orderBy("timestamp", "desc"), limit(20));
    const userPostsSnap = await getDocs(userPostsQ);
    const postsWithComments = await Promise.all(
      userPostsSnap.docs.map(async (postDoc) => ({
        postDoc,
        commentsSnap: await getDocs(
          query(collection(db, "posts", postDoc.id, "comments"), orderBy("timestamp", "desc"), limit(10)),
        ),
      })),
    );
    const userIdsToResolve = new Set();

    for (const { postDoc, commentsSnap } of postsWithComments) {
      const post = postDoc.data();
      for (const [emoji, users] of Object.entries(post.reactions || {})) {
        for (const userId of users.slice(-10)) {
          if (userId !== uid) {
            userIdsToResolve.add(userId);
            latestNotifs.push({
              id: `${postDoc.id}_like_${emoji}_${userId}`,
              type: "like",
              message: "",
              timestamp: post.timestamp || null,
              postId: postDoc.id,
              viewed: false,
              actorId: userId,
              emoji,
            });
          }
        }
      }

      commentsSnap.forEach((commentDoc) => {
        const comment = commentDoc.data();
        if (comment.authorId !== uid) {
          if (!comment.authorName && comment.authorId) userIdsToResolve.add(comment.authorId);
          latestNotifs.push({
            id: `${postDoc.id}_comment_${commentDoc.id}`,
            type: "comment",
            message: "",
            timestamp: comment.timestamp || null,
            postId: postDoc.id,
            viewed: false,
            actorId: comment.authorId,
            actorName: comment.authorName || "",
            commentText: comment.text || "",
          });
        }
      });
    }

    const resolvedNames = new Map(
      await Promise.all([...userIdsToResolve].map(async (uid) => [uid, await getUserName(uid)])),
    );
    latestNotifs.forEach((notification) => {
      if (notification.type === "like") {
        notification.message = `${resolvedNames.get(notification.actorId) || "Desconocido"} reaccionó con ${notification.emoji} a tu publicación.`;
        delete notification.actorId;
        delete notification.emoji;
      } else if (notification.type === "comment") {
        const name = notification.actorName || resolvedNames.get(notification.actorId) || "Desconocido";
        notification.message = `${name} comentó en tu publicación: "${notification.commentText}"`;
        delete notification.actorId;
        delete notification.actorName;
        delete notification.commentText;
      }
    });

    // Notificaciones directas (menciones, respuestas a comentarios y otras).
    const directNotifsSnap = await getDocs(
      query(
        collection(db, "notifications"),
        where("userId", "==", uid),
        orderBy("createdAt", "desc"),
        limit(50),
      ),
    );
    directNotifsSnap.forEach((notifDoc) => {
      const data = notifDoc.data();
      latestNotifs.push({
        id: `notif_${notifDoc.id}`,
        type: data.type || "info",
        message: data.message || data.text || "Tienes una nueva notificación.",
        timestamp: data.timestamp || data.createdAt || null,
        postId: data.postId || null,
        groupId: data.groupId || null,
        messageId: data.messageId || null,
        birthdayUid: data.birthdayUid || null,
        letterId: data.letterId || null,
        viewed: Boolean(data.read),
      });
    });

    // Solicitudes de amistad entrantes
    const currentUserDoc = await getDoc(doc(db, "users", uid));
    if (currentUserDoc.exists()) {
      const currentUserData = currentUserDoc.data();
      const friendRequests = currentUserData.friendRequests || [];
      for (const fromUserId of friendRequests) {
        if (fromUserId !== uid) {
          const name = await getUserName(fromUserId);
          latestNotifs.push({
            id: `friendreq_${fromUserId}`,
            type: "friendRequest",
            message: `${name} te envió una solicitud de amistad.`,
            timestamp: null,
            fromUserId,
            viewed: false,
          });
        }
      }
    }

    // Si cerraron sesión durante la sincronización, no se escribe nada.
    if (isStale()) return;

    // Estado leído guardado en la nube: aplica lo visto en otros dispositivos.
    const remoteReadIds = await loadRemoteNotificationReadState(uid);
    if (isStale()) return;

    // Integrar notificaciones nuevas con las guardadas en localStorage, preservando estado visto
    const storedNotifs = loadNotificationsFromStorage();

    // Crear un map para búsqueda rápida por id
    const storedMap = new Map(storedNotifs.map((n) => [n.id, n]));

    // Merge: preserver vistos; añadir nuevos si no existen
    latestNotifs.forEach((latest) => {
      latest.viewed = Boolean(
        latest.viewed || storedMap.get(latest.id)?.viewed || remoteReadIds.has(latest.id),
      );
    });

    // También conservar notifs almacenadas que ya no estén en Supabase (ej: historial)
    const allNotifsMap = new Map();
    latestNotifs.forEach((n) => allNotifsMap.set(n.id, n));
    storedNotifs.forEach((n) => {
      if (!allNotifsMap.has(n.id)) {
        allNotifsMap.set(n.id, n);
      }
    });

    // Arreglo final ordenado por timestamp o ID para estabilidad
    notificationsCache = Array.from(allNotifsMap.values()).sort((a, b) => {
      const aTime = a.timestamp && a.timestamp.toMillis ? a.timestamp.toMillis() : 0;
      const bTime = b.timestamp && b.timestamp.toMillis ? b.timestamp.toMillis() : 0;
      return bTime - aTime;
    });

    // Guardar en localStorage actualizado
    // Aplica el estado de la nube y sube a Supabase lo que se leyó solo en este dispositivo.
    notificationsCache.forEach((n) => {
      n.viewed = Boolean(n.viewed || remoteReadIds.has(n.id));
    });
    const pendingReadIds = notificationsCache
      .filter((n) => n.viewed && !remoteReadIds.has(n.id))
      .map((n) => n.id);
    if (pendingReadIds.length) saveRemoteNotificationReadState(uid, pendingReadIds);

    saveNotificationsToStorage(notificationsCache);
    const unreadCount = notificationsCache.filter((notification) => !notification.viewed).length;
    setNotificationBadge(unreadCount);
    if (tiempoRealState.realtimeNotificationBaselineReady) {
      const newUnread = notificationsCache.filter(
        (notification) => !notification.viewed && !storedMap.has(notification.id),
      );
      if (newUnread.length) playNotificationSound();
    }
    tiempoRealState.realtimeNotificationBaselineReady = true;
    renderNotifications();
  } catch (e) {
    console.error("Error sincronizando notificaciones:", e);
  }
}

// Cargar y mostrar notificaciones desde cache local (localStorage) y recargar en bg desde Supabase
export async function loadNotifications() {
  if (!elements.notificationsList) return;
  if (!getCurrentUser()) {
    elements.notificationsList.innerHTML = "<li>Inicia sesión para ver notificaciones.</li>";
    setNotificationBadge(0);
    return;
  }

  try {
    // Mostrar primero la copia local y después sincronizarla con Supabase.
    notificationsCache = loadNotificationsFromStorage();
    renderNotifications();
    await syncNotificationsWithDatabase();
    renderNotifications();
  } catch (error) {
    console.error("No se pudieron cargar las notificaciones:", error);
    elements.notificationsList.innerHTML =
      '<li role="status">No se pudieron cargar las notificaciones. Inténtalo de nuevo.</li>';
  }
}

// Renderizar lista en UI
export function renderNotifications() {
  elements.notificationsList.innerHTML = "";

  if (notificationsCache.length === 0) {
    const li = document.createElement("li");
    li.textContent = "No hay nuevas notificaciones.";
    elements.notificationsList.appendChild(li);
    setNotificationBadge(0);
    return;
  }

  let unreadCount = 0;

  notificationsCache.forEach((n) => {
    const li = document.createElement("li");
    li.style.userSelect = "none";
    li.classList.add("clickable");
    li.title = "Haz clic para ver";

    const msgSpan = document.createElement("span");
    msgSpan.textContent = n.message;
    li.appendChild(msgSpan);

    if (n.viewed) {
      li.classList.add("viewed");
    } else {
      unreadCount++;
    }

    li.onclick = () => {
      if (!n.viewed) {
        const changed = markNotificationViewedLocal(n.id);
        if (changed) {
          n.viewed = true;
          saveRemoteNotificationReadState(getCurrentUser()?.uid, [n.id]);
          unreadCount = Math.max(0, unreadCount - 1);
          setNotificationBadge(unreadCount);
          li.classList.add("viewed");
        }
      }

      if (n.viewed) msgSpan.classList.add("viewed");

      // Si es solicitud amistad, agregamos botón aceptar pequeño
      if (n.type === "friendRequest" && !n.viewed) {
        const acceptBtn = document.createElement("button");
        acceptBtn.textContent = "Aceptar";
        acceptBtn.style.marginLeft = "12px";
        acceptBtn.style.padding = "2px 8px";
        acceptBtn.style.fontSize = "12px";
        acceptBtn.style.borderRadius = "6px";
        acceptBtn.style.cursor = "pointer";
        acceptBtn.style.backgroundColor = "#2176FF";
        acceptBtn.style.color = "white";
        acceptBtn.title = "Aceptar solicitud de amistad";
        acceptBtn.onclick = async (e) => {
          e.stopPropagation(); // evitar trigger del click en li
          acceptBtn.disabled = true;
          acceptBtn.textContent = "Aceptando...";
          await acceptFriendRequestFromNotif(n.fromUserId);
        };
        li.appendChild(acceptBtn);
      }

      // Acción según tipo
      switch (n.type) {
        case "friendRequest":
          // Mostrar sección usuarios para gestionar solicitudes
          activateTab("users");
          break;
        case "message":
          // Abrir chat con remitente
          activateTab("messages");
          if (n.fromUserId) getUserName(n.fromUserId).then((name) => openChat(name, n.fromUserId));
          break;
        case "group_private_message":
          // Abre el chat grupal y resalta el mensaje privado (solo llega al tutor destinatario).
          activateTab("messages");
          window.openCampusGroupFromNotification?.(n.groupId, n.messageId);
          break;
        case "birthday":
          // Abre la felicitación para quien va a cumplir años.
          activateTab("home");
          abrirFelicitacion(n.birthdayUid);
          break;
        case "birthday_letter":
          activateTab("home");
          if (n.letterId) location.hash = `birthday-letter=${n.letterId}`;
          break;
        case "like":
        case "comment":
          // Ir a publicación respectiva
          goToPost(n.postId);
          break;
        default:
          activateTab("home");
          break;
      }
    };

    elements.notificationsList.appendChild(li);
  });

  setNotificationBadge(unreadCount);
}

// Actualiza el badge con el total de no leídos
export function setNotificationBadge(count) {
  if (count > 0) {
    elements.notificationBadge.textContent = count;
    elements.notificationBadge.classList.remove("hidden");
  } else {
    elements.notificationBadge.classList.add("hidden");
    elements.notificationBadge.textContent = "0";
  }
}

export function iniciarNotificaciones() {
  // Marcar todas las notificaciones como leídas en localStorage y actualizar UI
  elements.markAllReadBtn.onclick = async () => {
    const user = getCurrentUser();
    if (!user) return;

    notificationsCache.forEach((n) => {
      n.viewed = true;
    });

    saveNotificationsToStorage(notificationsCache);
    // Guarda el estado en Supabase para que no reaparezca como no leído en otro dispositivo.
    await saveRemoteNotificationReadState(
      user.uid,
      notificationsCache.map((n) => n.id),
    );
    loadNotifications();
  };
}
