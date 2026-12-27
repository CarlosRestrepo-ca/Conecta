// Ventana donde se muestra cada ajuste.
import { elements } from "../../nucleo/elementos.js";
import { getCurrentUser } from "../../nucleo/estado.js";
import { db, doc, getDoc } from "../../nucleo/supabase/index.js";

// Funciones del centro de configuración: preferencias de la cuenta y datos de privacidad en Supabase.
const settingsState = { userData: null };
export function closeSettingsDetail() {
  elements.settingsDetailModal?.classList.add("hidden");
  elements.settingsDetailModal
    ?.querySelector(".settings-detail-panel")
    ?.classList.remove("privacy-policy-panel");
}

export function openSettingsDetail(title, content) {
  elements.settingsDetailTitle.textContent = title;
  elements.settingsDetailContent.innerHTML = content;
  const panel = elements.settingsDetailModal?.querySelector(".settings-detail-panel");
  panel?.classList.toggle("privacy-policy-panel", title === "Políticas de privacidad");
  // Si se llegó desde Configuración, se puede volver a ella.
  document.getElementById("settingsDetailBack").hidden = elements.settingsModal.classList.contains("hidden");
  elements.settingsModal.classList.add("hidden");
  elements.settingsDetailModal.classList.remove("hidden");
}

export async function getSettingsUserData() {
  const sessionUser = getCurrentUser();
  if (!sessionUser) return {};
  const snap = await getDoc(doc(db, "users", sessionUser.uid));
  settingsState.userData = snap.exists() ? snap.data() : {};
  return settingsState.userData;
}
