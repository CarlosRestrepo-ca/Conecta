// Prepara la aplicación al entrar o salir de la cuenta y actualiza el estado en línea.
import { activateTab, showNavigation } from "../../interfaz/navegacion.js";
import { elements } from "../../nucleo/elementos.js";
import { getCurrentUser, setCurrentUser } from "../../nucleo/estado.js";
import {
  auth,
  db,
  doc,
  getDoc,
  onAuthStateChanged,
  serverTimestamp,
  updateDoc,
} from "../../nucleo/supabase/index.js";
import { clearChatMessages } from "../mensajes/chat.js";
import {
  setMessagesBadge,
  startUnreadMessageListeners,
  stopUnreadMessageListeners,
} from "../mensajes/no-leidos.js";
import {
  startRealtimeNotificationListeners,
  stopRealtimeNotificationListeners,
} from "../notificaciones/tiempo-real.js";
import { loadNotifications, setNotificationBadge } from "../notificaciones/notificaciones.js";
import { stopPostsListener } from "../publicaciones/feed.js";
import { resetLogoutButton } from "./cerrar-sesion.js";
import { hideAuthScreen, showAuthScreen, watchSignOut } from "./pantalla-acceso.js";

export function iniciarSesion() {
  watchSignOut(auth);
  // Register one unload handler; adding one per sign-in would leak listeners.
  window.addEventListener("beforeunload", () => {
    const sessionUser = getCurrentUser();
    if (!sessionUser) return;
    updateDoc(doc(db, "users", sessionUser.uid), {
      online: false,
      lastActive: serverTimestamp(),
    }).catch(() => {});
  });
  // Auth state change
  onAuthStateChanged(auth, async (user) => {
    resetLogoutButton();

    if (user) {
      setCurrentUser(user);
      hideAuthScreen();
      showNavigation(true);
      activateTab("home");
      const statusSnap = await getDoc(doc(db, "users", user.uid));

      const statusData = statusSnap.exists() ? statusSnap.data() : {};
      startUnreadMessageListeners();
      startRealtimeNotificationListeners();
      await updateDoc(doc(db, "users", user.uid), {
        online: statusData.activeStatus !== false,
        lastActive: serverTimestamp(),
      });

      await loadNotifications();
    } else {
      const previousUser = getCurrentUser();
      if (previousUser) {
        try {
          await updateDoc(doc(db, "users", previousUser.uid), {
            online: false,
            lastActive: serverTimestamp(),
          });
        } catch {}
      }
      setCurrentUser(null);
      stopUnreadMessageListeners();
      stopRealtimeNotificationListeners();
      showAuthScreen();
      showNavigation(false);
      // Restablecer completamente la vista pública tras cerrar sesión.

      elements.registerFullScreen?.classList.add("hidden");
      elements.authSection.scrollTop = 0;
      document.getElementById("loginForm")?.reset();
      document.getElementById("registerForm")?.reset();
      const appElement = document.getElementById("app");
      if (appElement) appElement.style.display = "flex";
      elements.homeSection.classList.add("hidden");
      elements.usersSection.classList.add("hidden");
      elements.profileSection.classList.add("hidden");
      elements.notificationsSection.classList.add("hidden");
      elements.messagesSection.classList.add("hidden");
      elements.userInfoSection.classList.add("hidden");
      elements.reactionsViewModal.classList.add("hidden");
      stopPostsListener();
      clearChatMessages();
      elements.postsContainer.innerHTML = "";
      elements.postSection.classList.add("hidden");
      setNotificationBadge(0);
      setMessagesBadge(0);
    }
  });
  setCurrentUser(null); // Mantiene window.currentUser por compatibilidad.
  // Actualiza la sesión compartida (state.js) en cada cambio de autenticación.
  onAuthStateChanged(auth, (user) => setCurrentUser(user));
}
