// Ventana flotante de CIPAS.
import { showCareer } from "./comun.js";

const toggle = document.getElementById("cipasToggle");
const body = document.getElementById("cipasBody");
const section = document.getElementById("cipasSection");
const app = document.getElementById("app");

export function iniciarVentanaCipas() {
  if (toggle && body && section && app) {
    let windowEl = null;

    const buildWindow = () => {
      const overlay = document.createElement("section");
      overlay.id = "cipasWindow";
      overlay.className = "cipas-window hidden";
      overlay.setAttribute("role", "dialog");
      overlay.setAttribute("aria-labelledby", "cipasWindowTitle");
      overlay.innerHTML = `
      <div class="cipas-window-header">
        <button type="button" class="cipas-window-back" aria-label="Volver"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 5-7 7 7 7"/></svg></button>
        <div class="cipas-window-heading">
          <h2 id="cipasWindowTitle" class="cipas-window-title">Grupos de CIPAS</h2>
          <small id="cipasWindowCareer"></small>
        </div>
      </div>
      <div class="cipas-window-content"></div>`;
      // Se coloca después del encabezado de la app para que logos e íconos sigan visibles.
      const appHeader = app.querySelector(":scope > header");
      if (appHeader) appHeader.after(overlay);
      else app.prepend(overlay);
      overlay.querySelector(".cipas-window-back").addEventListener("click", closeWindow);
      overlay.addEventListener("keydown", (event) => {
        if (event.key === "Escape") closeWindow();
      });
      return overlay;
    };

    function openWindow() {
      if (!windowEl) windowEl = buildWindow();
      windowEl.querySelector(".cipas-window-content").appendChild(body);
      // Altura real del encabezado de la app: el panel ocupa el resto de la pantalla en celular.
      const appHeader = app.querySelector(":scope > header");
      if (appHeader) windowEl.style.setProperty("--cipas-header-h", `${appHeader.offsetHeight}px`);
      showCareer();
      windowEl.classList.remove("hidden");
      document.body.classList.add("cipas-window-open");
      windowEl.querySelector(".cipas-window-back").focus();
    }

    function closeWindow() {
      if (!windowEl || windowEl.classList.contains("hidden")) return;
      // Al pulsar el botón original se cierran los listeners de cipas.js y se oculta el contenido.
      if (!body.hidden) toggle.click();
      section.appendChild(body);
      windowEl.classList.add("hidden");
      document.body.classList.remove("cipas-window-open");
      toggle.focus();
    }

    // Se ejecuta después del manejador de cipas.js, que abre el bloque al pulsar.
    toggle.addEventListener("click", () => {
      setTimeout(() => {
        if (!body.hidden) openWindow();
      }, 0);
    });
  }
}
