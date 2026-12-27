// Abre, cierra y pone en marcha la sección de CIPAS.
import { $ } from "../../nucleo/dom.js";
import { auth, onAuthStateChanged } from "../../nucleo/supabase/index.js";
import { renderShortcuts, subscribeShortcuts } from "./accesos.js";
import { buildChatShell, closeChat } from "./chat.js";
import { createCipa } from "./acciones.js";
import { loadMyProfile, subscribeCipas } from "./datos.js";
import { setStatus, showCareer } from "./comun.js";
import { cipasState, MIN_MEMBERS } from "./estado.js";

function toggleCreateForm(open) {
  $("cipaForm").hidden = !open;
  $("cipaCreateToggle").hidden = open;
  $("cipaCreateToggle").setAttribute("aria-expanded", String(open));
  if (open) $("cipaName").focus();
}

function updateCreateForm() {
  const form = $("cipaForm");
  showCareer();
  form.hidden = true;
  $("cipaCreateToggle").hidden = cipasState.isTutor || !cipasState.profile?.career;
  if (cipasState.isTutor) {
    setStatus("Vista de tutor: puedes ver las CIPAS creadas y la lista de sus integrantes.");
    return;
  }
  const hasCareer = Boolean(cipasState.profile?.career);
  form?.querySelectorAll("input, button").forEach((control) => {
    control.disabled = !hasCareer;
  });
  if (!hasCareer) setStatus("Completa tu carrera en Perfil para crear y ver las CIPAS de tu carrera.", true);
}

async function ensureReady() {
  if (!cipasState.me) return setStatus("Inicia sesión para ver las CIPAS.", true);
  try {
    cipasState.careerUsers = null;
    await loadMyProfile();
  } catch (error) {
    return setStatus(`No se pudo leer tu perfil: ${error.message}`, true);
  }
  updateCreateForm();
  subscribeCipas();
}

function openCipas() {
  $("cipasBody").hidden = false;
  $("cipasToggle").setAttribute("aria-expanded", "true");
  ensureReady();
}

function closeCipas() {
  cipasState.unsubscribeCipas?.();
  cipasState.unsubscribeCipas = null;
  closeChat();
  cipasState.cipas = [];
  cipasState.managingId = null;
  const body = $("cipasBody");
  if (body) body.hidden = true;
  $("cipasToggle")?.setAttribute("aria-expanded", "false");
  $("cipasList")?.replaceChildren();
  setStatus("");
}

export function iniciarCipas() {
  // ---------- Eventos ----------
  buildChatShell();
  $("cipasToggle")?.addEventListener("click", () => {
    if ($("cipasBody").hidden) openCipas();
    else closeCipas();
  });
  // Al cerrar "Grupos" se detienen los listeners para no consumir lecturas en segundo plano.
  $("messagesGroupsPanel")?.addEventListener("toggle", (event) => {
    if (!event.target.open) closeCipas();
    // En móvil, con "Grupos" abierto se ocultan los chats de personas, CIPAS y la ventana de chat.
    $("messagesSection")?.classList.toggle("messages-groups-open", event.target.open);
  });
  $("cipaCreateToggle")?.addEventListener("click", () => toggleCreateForm(true));
  $("cipaFormCancel")?.addEventListener("click", () => {
    $("cipaForm").reset();
    toggleCreateForm(false);
  });
  $("cipaForm")?.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!cipasState.me || !cipasState.profile?.career)
      return setStatus("Completa tu carrera en Perfil para crear una CIPAS.", true);
    const name = $("cipaName").value.trim();
    if (name.length < 3) return setStatus("El nombre de la CIPAS debe tener entre 3 y 60 caracteres.", true);
    const submit = event.target.querySelector("button[type='submit']");
    if (submit) submit.disabled = true;
    try {
      await createCipa(name);
      event.target.reset();
      toggleCreateForm(false);
      setStatus(`CIPAS “${name}” creada. Añade integrantes hasta llegar al mínimo de ${MIN_MEMBERS}.`);
    } catch (error) {
      setStatus(`No se pudo crear la CIPAS: ${error.message}`, true);
    } finally {
      if (submit) submit.disabled = false;
    }
  });
  onAuthStateChanged(auth, (user) => {
    cipasState.me = user ? { uid: user.uid } : null;
    cipasState.profile = null;
    cipasState.careerUsers = null;
    if (!user) {
      closeCipas();
      cipasState.unsubscribeShortcuts?.();
      cipasState.unsubscribeShortcuts = null;
      renderShortcuts([]);
      return;
    }
    subscribeShortcuts();
    if (!$("cipasBody")?.hidden) ensureReady();
  });
}
