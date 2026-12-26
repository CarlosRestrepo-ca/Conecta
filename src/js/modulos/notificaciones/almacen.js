// Guarda qué notificaciones ya se leyeron, en el dispositivo y en la cuenta.
import { getCurrentUser } from "../../nucleo/estado.js";
import { db, doc, getDoc, serverTimestamp, setDoc } from "../../nucleo/supabase/index.js";

// El sonido de notificaciones vive en notification-sound.js (importado arriba).

// Leer notificaciones almacenadas en localStorage
export function loadNotificationsFromStorage() {
  const user = getCurrentUser();
  if (!user) return [];
  const raw = localStorage.getItem(`notif_data_${user.uid}`);
  if (!raw) return [];
  try {
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

// Guardar notificaciones actualizadas en localStorage
export function saveNotificationsToStorage(notifications) {
  const user = getCurrentUser();
  if (!user) return;
  localStorage.setItem(`notif_data_${user.uid}`, JSON.stringify(notifications));
}

// Marcar notificación como vista en storage
export function markNotificationViewedLocal(notifId) {
  const notifs = loadNotificationsFromStorage();
  const idx = notifs.findIndex((n) => n.id === notifId);
  if (idx !== -1 && !notifs[idx].viewed) {
    notifs[idx].viewed = true;
    saveNotificationsToStorage(notifs);
    return true;
  }
  return false;
}

// Estado de lectura de notificaciones en Supabase (documento notificationReadState/{uid}) para verlo en cualquier dispositivo.
const NOTIFICATION_READ_STATE_LIMIT = 500;
export async function loadRemoteNotificationReadState(uid) {
  try {
    const snap = await getDoc(doc(db, "notificationReadState", uid));
    const ids = snap.exists() && Array.isArray(snap.data().viewedIds) ? snap.data().viewedIds : [];
    return new Set(ids);
  } catch (error) {
    console.warn("No se pudo cargar el estado de lectura de notificaciones:", error);
    return new Set();
  }
}

export async function saveRemoteNotificationReadState(uid, ids) {
  if (!uid || !ids?.length) return;
  try {
    const ref = doc(db, "notificationReadState", uid);
    const snap = await getDoc(ref);
    const previous = snap.exists() && Array.isArray(snap.data().viewedIds) ? snap.data().viewedIds : [];
    const merged = [...new Set([...previous, ...ids])].slice(-NOTIFICATION_READ_STATE_LIMIT);
    await setDoc(ref, { viewedIds: merged, updatedAt: serverTimestamp() }, { merge: true });
  } catch (error) {
    console.warn("No se pudo guardar el estado de lectura de notificaciones:", error);
  }
}
