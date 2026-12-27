// Botón de cerrar sesión.
import { elements } from "../../nucleo/elementos.js";
import { getCurrentUser } from "../../nucleo/estado.js";
import { disablePush } from "../notificaciones/push.js";
import { auth, db, doc, serverTimestamp, signOut, updateDoc } from "../../nucleo/supabase/index.js";

// Mantiene el botón reutilizable también cuando se inicia otra sesión sin recargar.
let isLoggingOut = false;
let logoutGeneration = 0;
export function resetLogoutButton() {
  logoutGeneration++;
  isLoggingOut = false;
  elements.btnLogout.disabled = false;
  elements.btnLogout.classList.remove("is-logging-out");
  elements.btnLogout.removeAttribute("aria-busy");
}

export function iniciarCerrarSesion() {
  elements.btnLogout.onclick = async () => {
    const sessionUser = getCurrentUser();
    if (isLoggingOut || !sessionUser || !confirm("¿Cerrar sesión?")) return;
    const user = sessionUser;
    const generation = ++logoutGeneration;
    isLoggingOut = true;
    elements.btnLogout.disabled = true;
    elements.btnLogout.setAttribute("aria-busy", "true");
    elements.btnLogout.classList.add("is-logging-out");

    try {
      const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      await new Promise((resolve) => setTimeout(resolve, reducedMotion ? 0 : 780));
      if (generation !== logoutGeneration || auth.currentUser?.uid !== user.uid) return;
      elements.settingsMenu.classList.add("hidden");
      try {
        await updateDoc(doc(db, "users", user.uid), {
          online: false,
          lastActive: serverTimestamp(),
        });
      } catch {}
      if (generation !== logoutGeneration || auth.currentUser?.uid !== user.uid) return;
      // Quien use después este dispositivo no debe recibir avisos de esta cuenta.
      await disablePush().catch(() => {});
      await signOut(auth);
    } catch (error) {
      alert("No se pudo cerrar sesión: " + error.message);
    } finally {
      if (generation === logoutGeneration) resetLogoutButton();
    }
  };
}
