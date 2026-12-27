// Mostrar u ocultar que estás en línea.
import { elements } from "../../nucleo/elementos.js";
import { getCurrentUser } from "../../nucleo/estado.js";
import { db, doc, updateDoc } from "../../nucleo/supabase/index.js";
import { closeSettingsDetail, getSettingsUserData, openSettingsDetail } from "./detalle.js";

export async function showActiveStatusSettings() {
  const data = await getSettingsUserData();
  const enabled = data.activeStatus !== false;
  openSettingsDetail(
    "Estado activo",
    `<p>Cuando lo desactives, otras personas no podrán ver si estás en línea o tu última actividad.</p><label class="aj-opcion"><span class="aj-texto"><b>Mostrar mi estado activo</b></span><input id="activeStatusToggle" class="aj-interruptor" type="checkbox" role="switch" ${enabled ? "checked" : ""}></label><button class="settings-action" id="saveActiveStatus">Guardar estado</button>`,
  );
  document.getElementById("saveActiveStatus").onclick = async () => {
    const activeStatus = document.getElementById("activeStatusToggle").checked;
    try {
      await updateDoc(doc(db, "users", getCurrentUser().uid), {
        activeStatus,
        online: activeStatus,
      });
      elements.activeStatusSummary.textContent = activeStatus
        ? "Visible para tus amigos"
        : "Oculto para los demás";
      closeSettingsDetail();
    } catch (error) {
      alert("No se pudo guardar el estado: " + error.message);
    }
  };
}
