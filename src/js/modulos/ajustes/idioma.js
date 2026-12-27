// Selección del idioma.
import { applyLanguage } from "../../idioma/traductor.js";
import { closeSettingsDetail, openSettingsDetail } from "./detalle.js";

export function showLanguageSettings() {
  const current = localStorage.getItem("appLanguage") || "es";
  const option = (code, name) =>
    `<label class="aj-opcion"><input type="radio" name="appLanguage" value="${code}" ${current === code ? "checked" : ""}><span class="aj-texto"><b data-no-translate lang="${code}">${name}</b></span></label>`;
  openSettingsDetail(
    "Idioma",
    `<p>Selecciona el idioma principal de la aplicación.</p>${option("es", "Español")}${option("en", "English")}<button class="settings-action" id="saveLanguageSettings">Guardar idioma</button>`,
  );
  document.getElementById("saveLanguageSettings").onclick = () => {
    const language = document.querySelector('input[name="appLanguage"]:checked').value;
    localStorage.setItem("appLanguage", language);
    applyLanguage(language);
    alert(language === "en" ? "Language saved." : "Idioma guardado.");
    closeSettingsDetail();
  };
}
