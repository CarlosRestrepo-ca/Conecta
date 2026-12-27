// Datos reales que muestran el menú de ajustes y la ventana de Configuración.
import { DEFAULT_AVATAR } from "../../nucleo/imagenes.js";
import { elements } from "../../nucleo/elementos.js";
import { getSubscription, pushSupported } from "../notificaciones/push.js";
import { getSettingsUserData } from "./detalle.js";

const setText = (id, text) => {
  const node = document.getElementById(id);
  if (node) node.textContent = text;
};

// Foto y nombre de la cuenta en el menú.
export async function showMenuProfile() {
  const photo = document.getElementById("menuProfilePhoto");
  if (!photo.getAttribute("src")) photo.src = DEFAULT_AVATAR;
  try {
    const data = await getSettingsUserData();
    photo.onerror = () => {
      photo.onerror = null;
      photo.src = DEFAULT_AVATAR;
    };
    photo.src = data.profile?.photo || DEFAULT_AVATAR;
    setText("menuProfileName", data.profile?.name?.trim() || data.username || "CONECTA");
  } catch (error) {
    console.warn("No se pudo cargar la cuenta en el menú:", error);
  }
}

// Cada opción muestra cómo está configurada ahora mismo.
export async function updateSettingsSummaries() {
  setText("languageSummary", localStorage.getItem("appLanguage") === "en" ? "English" : "Español");
  try {
    const data = await getSettingsUserData();
    elements.activeStatusSummary.textContent =
      data.activeStatus === false ? "Oculto para los demás" : "Visible para tus amigos";
    const active =
      pushSupported() && Notification.permission === "granted" && Boolean(await getSubscription());
    setText("pushSummary", active ? "Activadas en este dispositivo" : "Desactivadas en este dispositivo");
  } catch (error) {
    console.warn("No se pudo actualizar el resumen de ajustes:", error);
  }
}
