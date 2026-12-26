// Traduce los avisos del navegador (alert, confirm y prompt).
import { translateText } from "./traductor.js";

// Conserva las funciones nativas del navegador y traduce sus mensajes cuando se selecciona inglés.
const nativeAlert = window.alert.bind(window);
const nativeConfirm = window.confirm.bind(window);
const nativePrompt = window.prompt.bind(window);

export function iniciarDialogos() {
  window.alert = (message) =>
    nativeAlert((localStorage.getItem("appLanguage") || "es") === "en" ? translateText(message) : message);
  window.confirm = (message) =>
    nativeConfirm((localStorage.getItem("appLanguage") || "es") === "en" ? translateText(message) : message);
  window.prompt = (message, defaultValue) =>
    nativePrompt(
      (localStorage.getItem("appLanguage") || "es") === "en" ? translateText(message) : message,
      defaultValue,
    );
}
