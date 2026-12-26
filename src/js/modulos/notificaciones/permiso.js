// Pide permiso para mostrar avisos del sistema.

// Pide permiso para mostrar avisos y vincula el dispositivo (push-notifications.js).
export async function requestNotificationPermissionAndToken() {
  if (!("Notification" in window)) return;
  try {
    if ((await Notification.requestPermission()) === "granted") await window.enablePushNotifications?.();
  } catch (err) {
    console.warn("No se pudieron activar los avisos:", err);
  }
}
