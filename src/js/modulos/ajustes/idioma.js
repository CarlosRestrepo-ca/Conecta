// Selección del idioma.
import { applyLanguage } from "../../idioma/traductor.js";
import { closeSettingsDetail, openSettingsDetail } from "./detalle.js";

export function showLanguageSettings() {
  const current = localStorage.getItem("appLanguage") || "es";
  openSettingsDetail(
    "Configuración de idioma",
    `<p>Selecciona el idioma principal de la aplicación.</p><label>Idioma<select id="appLanguageSelect"><option value="es" ${current === "es" ? "selected" : ""}>Español</option><option value="en" ${current === "en" ? "selected" : ""}>English</option></select></label><button class="settings-action" id="saveLanguageSettings">Guardar idioma</button>`,
  );
  document.getElementById("saveLanguageSettings").onclick = () => {
    const language = document.getElementById("appLanguageSelect").value;
    localStorage.setItem("appLanguage", language);
    applyLanguage(language);
    alert(language === "en" ? "Language saved." : "Idioma guardado.");
    closeSettingsDetail();
  };
}
