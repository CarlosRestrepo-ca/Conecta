// Avisos del sistema: con el permiso concedido, muestra un aviso cuando llega una notificación
// y CONECTA está abierta en segundo plano. (Los avisos con la app cerrada requieren un servicio push aparte.)
import { getAuth, onAuthStateChanged, collection, getDatabase, onSnapshot, query, where } from "./supabase-client.js";

const db = getDatabase();
let stopListening = null;

const canNotify = () => "Notification" in window && Notification.permission === "granted";

async function showSystemNotification(id, data) {
  if (!canNotify() || document.visibilityState === "visible") return;
  const options = {
    body: String(data.message || data.text || "Tienes una nueva notificación.").slice(0, 160),
    icon: "./icon.svg", tag: `notif_${id}`,
    data: data.postId ? `./#post_${data.postId}` : data.groupId ? "./#messages" : "./",
  };
  try {
    const registration = await navigator.serviceWorker?.getRegistration();
    if (registration) await registration.showNotification("CONECTA", options);
    else new Notification("CONECTA", options);
  } catch (error) {
    console.warn("No se pudo mostrar el aviso:", error);
  }
}

function listen(user) {
  stopListening?.();
  stopListening = null;
  if (!user || !canNotify()) return;
  let first = true;
  stopListening = onSnapshot(query(collection(db, "notifications"), where("userId", "==", user.uid)), (snapshot) => {
    if (!first) snapshot.docChanges().filter((change) => change.type === "added")
      .forEach((change) => showSystemNotification(change.doc.id, change.doc.data()));
    first = false;
  }, (error) => console.warn("No se pudieron escuchar las notificaciones:", error));
}

window.enablePushNotifications = async () => {
  if (!("Notification" in window)) return { ok: false, message: "Este navegador no admite notificaciones." };
  if (Notification.permission !== "granted") return { ok: false, message: "Primero debes conceder el permiso de notificaciones." };
  const user = getAuth().currentUser;
  if (!user) return { ok: false, message: "Permiso concedido. Inicia sesión para recibir notificaciones." };
  listen(user);
  return { ok: true };
};

onAuthStateChanged(getAuth(), listen);
