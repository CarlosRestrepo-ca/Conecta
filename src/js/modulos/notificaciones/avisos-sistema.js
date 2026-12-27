// Activa los avisos al entrar. Si el navegador no admite push, avisa mientras CONECTA siga abierta en segundo plano.
import {
  auth,
  collection,
  db,
  onAuthStateChanged,
  onSnapshot,
  query,
  where,
} from "../../nucleo/supabase/index.js";
import { enablePush, pushSupported, pushTurnedOff } from "./push.js";

let stopListening = null;
const canNotify = () => "Notification" in window && Notification.permission === "granted";
async function showSystemNotification(id, data) {
  if (!canNotify() || document.visibilityState === "visible") return;
  const options = {
    body: String(data.message || data.text || "Tienes una nueva notificación.").slice(0, 160),
    icon: "./img/app-192.png",
    tag: `aviso_${id}`,
    data: data.postId ? `./#post_${data.postId}` : data.groupId ? `./#grupo_${data.groupId}` : "./#avisos",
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
  stopListening = onSnapshot(
    query(collection(db, "notifications"), where("userId", "==", user.uid)),
    (snapshot) => {
      if (!first)
        snapshot
          .docChanges()
          .filter((change) => change.type === "added")
          .forEach((change) => showSystemNotification(change.doc.id, change.doc.data()));
      first = false;
    },
    (error) => console.warn("No se pudieron escuchar las notificaciones:", error),
  );
}

async function activate(user) {
  if (!pushSupported()) return listen(user);
  try {
    await enablePush();
  } catch (error) {
    listen(user);
    throw error;
  }
}

export function iniciarAvisosSistema() {
  window.enablePushNotifications = async () => {
    if (!("Notification" in window))
      return { ok: false, message: "Este navegador no admite notificaciones." };
    if (Notification.permission !== "granted")
      return { ok: false, message: "Primero debes conceder el permiso de notificaciones." };
    const user = auth.currentUser;
    if (!user) return { ok: false, message: "Permiso concedido. Inicia sesión para recibir notificaciones." };
    try {
      await activate(user);
      return { ok: true };
    } catch (error) {
      return { ok: false, message: error.message };
    }
  };
  onAuthStateChanged(auth, (user) => {
    window.dispatchEvent(new CustomEvent("conecta:sesion", { detail: Boolean(user) }));
    stopListening?.();
    stopListening = null;
    if (!user || !canNotify() || pushTurnedOff()) return;
    activate(user).catch((error) => console.warn("No se pudieron activar los avisos:", error));
  });
}
