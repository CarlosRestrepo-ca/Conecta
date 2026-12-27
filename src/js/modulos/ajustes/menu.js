// Menú de ajustes y conexión de cada botón con su panel.
import { closeAllOpenWindows } from "../../interfaz/navegacion.js";
import { elements } from "../../nucleo/elementos.js";
import { initTheme, isDarkMode, setTheme } from "../../interfaz/tema.js";
import { openTermsModalFromSettings } from "../cuenta/terminos.js";
import { showAcademicPortals, showInviteSettings } from "./enlaces.js";
import { showActiveStatusSettings } from "./estado-activo.js";
import { showLanguageSettings } from "./idioma.js";
import { showAccountPrivacy } from "./privacidad.js";
import { closeSettingsDetail } from "./detalle.js";
import { showMenuProfile, updateSettingsSummaries } from "./resumen.js";

// El sonido de las reacciones se genera localmente con Web Audio desde index.html.

// Cambios en setupPressReaction para que el popup de reacciones permanezca visible hasta que el usuario elija una opción

// Assistance button to WhatsApp in settings menu
const btnAssistance = document.getElementById("btnAssistance");

export function iniciarMenuAjustes() {
  // Sube un archivo de imagen a Cloudinary y devuelve la URL segura que se guarda en la publicación.

  // Tema claro/oscuro en theme.js.
  elements.btnThemeToggle.onclick = () => setTheme(!isDarkMode());
  initTheme();
  // Abre y cierra el menú de ajustes; un clic fuera del menú lo oculta.
  elements.btnSettings.onclick = (e) => {
    e.stopPropagation();
    const wasOpen = !elements.settingsMenu.classList.contains("hidden");
    closeAllOpenWindows();
    if (wasOpen) return;
    elements.settingsMenu.classList.remove("hidden");
    showMenuProfile();
  };
  document.body.addEventListener("click", (event) => {
    if (elements.settingsMenu.classList.contains("hidden")) return;
    if (
      event.target.closest(
        "#settingsContainer, #settingsMenu, #settingsModal, #settingsDetailModal, #manualModal, #termsModal, #campusFeatures",
      )
    )
      return;
    elements.settingsMenu.classList.add("hidden");
  });
  const openSettings = () => {
    elements.settingsMenu.classList.add("hidden");
    elements.settingsModal.classList.remove("hidden");
    updateSettingsSummaries();
  };
  elements.btnOpenSettings.onclick = openSettings;
  document.getElementById("menuProfileCard").onclick = () => elements.btnProfile.click();
  document.getElementById("settingsDetailBack").onclick = () => {
    closeSettingsDetail();
    openSettings();
  };
  elements.btnInviteFriend.onclick = showInviteSettings;
  elements.btnInviteFriendFromSettings.onclick = showInviteSettings;
  elements.btnAcademicPortals.onclick = showAcademicPortals;
  elements.btnLanguageSettings.onclick = showLanguageSettings;
  elements.btnActiveStatus.onclick = showActiveStatusSettings;
  elements.btnAccountPrivacy.onclick = showAccountPrivacy;
  elements.btnTermsSettings.onclick = openTermsModalFromSettings;
  elements.closeSettingsBtn.onclick = () => elements.settingsModal.classList.add("hidden");
  elements.closeSettingsDetailBtn.onclick = closeSettingsDetail;
  elements.settingsModal.addEventListener("click", (event) => {
    if (event.target.dataset.closeSettings) elements.settingsModal.classList.add("hidden");
  });
  elements.settingsDetailModal.addEventListener("click", (event) => {
    if (event.target.dataset.closeSettingsDetail) closeSettingsDetail();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    if (!elements.settingsDetailModal.classList.contains("hidden")) closeSettingsDetail();
    else if (!elements.settingsModal.classList.contains("hidden"))
      elements.settingsModal.classList.add("hidden");
    else elements.settingsMenu.classList.add("hidden");
  });
  btnAssistance.addEventListener("click", () => {
    window.open(
      "https://wa.me/573145033938?text=Hola,%20solicito%20asistencia%20personal",
      "_blank",
      "noopener,noreferrer",
    );
  });
}
