// Decide quién está en línea y mantiene al día la propia presencia.
import { auth, db, doc, getDoc, onAuthStateChanged, serverTimestamp, updateDoc } from "./supabase/index.js";

const BEAT_MS = 2 * 60 * 1000;
const FRESH_MS = 5 * 60 * 1000;
let lastBeat = 0;

// "online" puede quedarse activado si el navegador se cierra de golpe: solo cuenta con actividad reciente.
export function isOnline(data) {
  if (!data?.online || data.activeStatus === false) return false;
  const last = data.lastActive?.toMillis?.() || 0;
  return Date.now() - last < FRESH_MS;
}

async function beat() {
  const uid = auth.currentUser?.uid;
  if (!uid || document.visibilityState !== "visible" || navigator.onLine === false) return;
  if (Date.now() - lastBeat < BEAT_MS - 5000) return;
  lastBeat = Date.now();
  try {
    const snap = await getDoc(doc(db, "users", uid));
    if (!snap.exists() || snap.data().activeStatus === false || auth.currentUser?.uid !== uid) return;
    await updateDoc(doc(db, "users", uid), { online: true, lastActive: serverTimestamp() });
  } catch (error) {
    console.warn("No se pudo actualizar la presencia:", error);
  }
}

export function iniciarPresencia() {
  // Al entrar, la sesión ya guarda la actividad; el primer aviso toca un poco después.
  onAuthStateChanged(auth, () => {
    lastBeat = Date.now();
  });
  setInterval(beat, 30000);
  document.addEventListener("visibilitychange", beat);
}
