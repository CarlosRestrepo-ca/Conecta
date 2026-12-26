// Abre y cierra el manual de uso.
import { elements } from "../../nucleo/elementos.js";

// El manual se superpone a Ajustes: interactuar con él no debe cerrar el menú.
function closeManual() {
  elements.manualModal.classList.add("hidden");
  elements.settingsMenu.classList.remove("hidden");
  elements.btnManual.focus();
}

export function iniciarManual() {
  elements.btnManual.onclick = (event) => {
    event.stopPropagation();
    elements.settingsMenu.classList.remove("hidden");
    elements.manualModal.classList.remove("hidden");
  };
  elements.closeManualBtn.onclick = (event) => {
    event.stopPropagation();
    closeManual();
  };
  elements.manualModal.addEventListener("click", (event) => {
    event.stopPropagation();
    if (event.target === elements.manualModal) closeManual();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !elements.manualModal.classList.contains("hidden")) {
      event.preventDefault();
      closeManual();
    }
  });
}
