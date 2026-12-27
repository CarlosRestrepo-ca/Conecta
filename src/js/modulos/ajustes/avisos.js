// Ajuste para activar o desactivar los avisos en este dispositivo.
import { disablePush, enablePush, getSubscription, pushSupported } from "../notificaciones/push.js";
import { closeSettingsDetail, openSettingsDetail } from "./detalle.js";

const isIOS =
  /iphone|ipad|ipod/i.test(navigator.userAgent) ||
  (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

async function showPushSettings() {
  const intro = "Recibe mensajes, comentarios, reacciones y solicitudes aunque CONECTA esté cerrada.";
  if (!pushSupported()) {
    const help = isIOS
      ? "En iPhone o iPad, abre CONECTA en Safari, toca Compartir, elige “Añadir a pantalla de inicio” y ábrela desde ese icono."
      : "Este navegador no admite avisos. Prueba con Chrome, Edge o Firefox.";
    openSettingsDetail("Notificaciones", `<p>${intro}</p><p>${help}</p>`);
    return;
  }
  if (Notification.permission === "denied") {
    openSettingsDetail(
      "Notificaciones",
      `<p>${intro}</p><p>El navegador tiene bloqueados los avisos de CONECTA. Permítelos desde el icono junto a la dirección de la página y vuelve a entrar.</p>`,
    );
    return;
  }
  const active = Notification.permission === "granted" && Boolean(await getSubscription());
  openSettingsDetail(
    "Notificaciones",
    `<p>${intro}</p><p>En este dispositivo están <strong>${active ? "activadas" : "desactivadas"}</strong>.</p><button class="settings-action" id="togglePushBtn">${active ? "Desactivar" : "Activar"}</button>`,
  );
  const button = document.getElementById("togglePushBtn");
  button.onclick = async () => {
    button.disabled = true;
    try {
      if (active) await disablePush({ remember: true });
      else {
        if ((await Notification.requestPermission()) !== "granted")
          throw new Error("No se concedió el permiso.");
        await enablePush();
      }
      closeSettingsDetail();
      alert(active ? "Notificaciones desactivadas en este dispositivo." : "Notificaciones activadas.");
    } catch (error) {
      button.disabled = false;
      alert("No se pudo cambiar: " + error.message);
    }
  };
}

export function iniciarAjusteAvisos() {
  document.getElementById("btnPushSettings").onclick = showPushSettings;
}
