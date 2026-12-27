// Guía de 3 pasos para completar el perfil: nombre, foto, y carrera con semestre.
import { uploadFile } from "../../nucleo/archivos.js";
import { getCurrentUser } from "../../nucleo/estado.js";
import { db, doc, getDoc, updateDoc } from "../../nucleo/supabase/index.js";
import { startTourIfNew } from "./guia-de-uso.js";
import { loadProfile } from "../perfil/mi-perfil.js";

const LATER_MS = 3 * 24 * 60 * 60 * 1000;
const dialog = document.getElementById("welcomeGuide");
const find = (selector) => dialog.querySelector(selector);
const laterKey = (uid) => `conecta-guia-despues_${uid}`;

const guide = { uid: "", step: 0, photo: "", file: null, preview: "", saving: false };

function wasPostponed(uid) {
  try {
    return Date.now() - Number(localStorage.getItem(laterKey(uid)) || 0) < LATER_MS;
  } catch {
    return false;
  }
}

function setPhotoPreview(url) {
  const image = find("#guidePhotoPreview");
  image.hidden = !url;
  if (url) image.src = url;
  else image.removeAttribute("src");
  find("#guidePhotoEmpty").toggleAttribute("hidden", Boolean(url));
  find("#guidePhotoLabel").textContent = url ? "Cambiar foto" : "Elegir foto";
}

function clearFile() {
  if (guide.preview) URL.revokeObjectURL(guide.preview);
  guide.preview = "";
  guide.file = null;
  find("#guidePhotoInput").value = "";
}

function showStep(step) {
  guide.step = step;
  find("#guideError").textContent = "";
  dialog.querySelectorAll("[data-guide-step]").forEach((panel) => {
    panel.hidden = Number(panel.dataset.guideStep) !== step;
  });
  dialog.querySelectorAll(".guide-progress i").forEach((bar, index) => {
    bar.classList.toggle("is-done", index <= step);
  });
  find("#guideCount").textContent = `Paso ${step + 1} de 3`;
  find("#guideBack").hidden = step === 0;
  refreshNext();
  const field = find(`[data-guide-step="${step}"] :is(input:not([type="file"]), select)`);
  (field || find("#guideNext")).focus({ preventScroll: true });
}

function refreshNext() {
  const next = find("#guideNext");
  next.disabled = guide.saving;
  if (guide.saving) next.textContent = "Guardando…";
  else if (guide.step === 2) next.textContent = "Terminar";
  else if (guide.step === 1 && !guide.file && !guide.photo) next.textContent = "Omitir por ahora";
  else next.textContent = "Continuar";
}

// Guarda solo los datos del paso actual, sin tocar el resto del perfil.
async function saveStep() {
  const user = doc(db, "users", guide.uid);
  if (guide.step === 0) {
    const name = find("#guideName").value.trim().replace(/\s+/g, " ");
    if (name.length < 3) throw new Error("Escribe tu nombre y apellido.");
    await updateDoc(user, { "profile.name": name });
  } else if (guide.step === 1) {
    if (!guide.file) return;
    const url = await uploadFile(guide.file, "image");
    await updateDoc(user, { "profile.photo": url });
    guide.photo = url;
    clearFile();
    setPhotoPreview(url);
  } else {
    const career = find("#guideCareer").value;
    const semester = find("#guideSemester").value;
    if (!career || !semester) throw new Error("Elige tu carrera y tu semestre.");
    await updateDoc(user, { "profile.career": career, "profile.semester": semester });
  }
}

async function next() {
  if (guide.saving) return;
  if (getCurrentUser()?.uid !== guide.uid) return dialog.close();
  guide.saving = true;
  find("#guideError").textContent = "";
  refreshNext();
  try {
    await saveStep();
    guide.saving = false;
    if (guide.step < 2) return showStep(guide.step + 1);
    dialog.close();
    await loadProfile();
  } catch (error) {
    find("#guideError").textContent = error.message || "No se pudo guardar. Inténtalo de nuevo.";
  } finally {
    guide.saving = false;
    refreshNext();
  }
}

function postpone() {
  try {
    localStorage.setItem(laterKey(guide.uid), String(Date.now()));
  } catch {
    // Sin almacenamiento, la guía volverá a salir en el próximo ingreso.
  }
  dialog.close();
}

// Espera a que termine la pantalla de carga para no taparla.
function splashFinished() {
  const splash = document.getElementById("splashOverlay");
  const isDone = () => !splash || splash.getAttribute("aria-busy") === "false";
  if (isDone()) return Promise.resolve();
  return new Promise((resolve) => {
    const observer = new MutationObserver(() => {
      if (!isDone()) return;
      observer.disconnect();
      resolve();
    });
    observer.observe(splash, { attributes: true, attributeFilter: ["aria-busy"] });
  });
}

// Primer ingreso: completa el perfil si falta algún dato y después muestra la guía de uso.
export async function openGuideIfNeeded() {
  const uid = getCurrentUser()?.uid;
  if (!dialog || dialog.open || !uid) return;
  try {
    const snap = await getDoc(doc(db, "users", uid));
    if (!snap.exists() || !snap.data().termsAccepted) return;
    await splashFinished();
    if (dialog.open || getCurrentUser()?.uid !== uid) return;
    guide.uid = uid;
    const profile = snap.data().profile || {};
    const pending = [!profile.name?.trim(), !profile.photo, !profile.career || !profile.semester];
    if (!pending.includes(true) || wasPostponed(uid)) return startTourIfNew(uid);
    openProfileSteps(profile, pending.indexOf(true));
  } catch (error) {
    console.warn("No se pudo abrir la guía de primer ingreso:", error);
  }
}

function openProfileSteps(profile, firstStep) {
  guide.photo = profile.photo || "";
  clearFile();
  find("#guideName").value = profile.name || "";
  for (const [target, source, value] of [
    ["guideCareer", "profileCareer", profile.career],
    ["guideSemester", "profileSemester", profile.semester],
  ]) {
    const select = document.getElementById(target);
    select.innerHTML = document.getElementById(source).innerHTML;
    select.value = value || "";
  }
  setPhotoPreview(guide.photo);
  dialog.showModal();
  showStep(firstStep);
}

export function iniciarPrimerIngreso() {
  if (!dialog) return;
  find("form").addEventListener("submit", (event) => {
    event.preventDefault();
    next();
  });
  find("#guideBack").addEventListener("click", () => !guide.saving && showStep(guide.step - 1));
  find("#guideLater").addEventListener("click", postpone);
  dialog.addEventListener("close", () => startTourIfNew(guide.uid));
  dialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    if (!guide.saving) postpone();
  });
  find("#guidePhotoInput").addEventListener("change", (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (guide.preview) URL.revokeObjectURL(guide.preview);
    guide.file = file;
    guide.preview = URL.createObjectURL(file);
    setPhotoPreview(guide.preview);
    find("#guideError").textContent = "";
    refreshNext();
  });
}
