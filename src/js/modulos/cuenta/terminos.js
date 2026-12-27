// Ventana y aceptación de los términos y condiciones.
import { activateTab, showNavigation } from "../../interfaz/navegacion.js";
import { elements } from "../../nucleo/elementos.js";
import { getCurrentUser, setCurrentUser } from "../../nucleo/estado.js";
import { auth, db, doc, getDoc, onAuthStateChanged, updateDoc } from "../../nucleo/supabase/index.js";
import { clearChatMessages } from "../mensajes/chat.js";
import { setMessagesBadge, stopUnreadMessageListeners } from "../mensajes/no-leidos.js";
import { stopRealtimeNotificationListeners } from "../notificaciones/tiempo-real.js";
import { setNotificationBadge } from "../notificaciones/notificaciones.js";
import { stopPostsListener } from "../publicaciones/feed.js";
import { TERMS_TEXT } from "./terminos-texto.js";
import { openGuideIfNeeded } from "./primer-ingreso.js";
import { hideAuthScreen, showAuthScreen } from "./pantalla-acceso.js";

// Renderiza el contenido de los términos en el idioma activo con secciones, casilla y botón.
export function renderTermsContent(language) {
  const copy = TERMS_TEXT[language === "en" ? "en" : "es"];
  const setText = (id, text) => {
    const element = document.getElementById(id);
    if (element) element.textContent = text;
  };
  setText("termsTitle", copy.title);
  setText("termsIntro", copy.intro);
  setText("termsConsentText", copy.consent);
  setText("acceptTermsBtn", copy.accept);
  const closeButton = document.getElementById("termsCloseButton");
  if (closeButton) closeButton.setAttribute("aria-label", copy.close);

  const content = document.getElementById("termsContent");
  if (!content) return;
  content.replaceChildren(
    ...copy.sections.map((section) => {
      const card = document.createElement("section");
      card.className = "terms-section";
      const head = document.createElement("div");
      head.className = "terms-section-head";
      const icon = document.createElement("span");
      icon.className = "terms-section-icon";
      icon.setAttribute("aria-hidden", "true");
      icon.textContent = section.icon;
      const heading = document.createElement("h3");
      heading.textContent = section.title;
      head.append(icon, heading);
      card.append(head);
      section.paragraphs.forEach((text) => {
        const paragraph = document.createElement("p");
        paragraph.textContent = text;
        card.append(paragraph);
      });
      return card;
    }),
  );
}

// Mostrar modal de términos si no aceptados antes
async function checkTermsAccepted(userId) {
  // Usamos localStorage + Supabase campo para persistencia sencilla
  // Primero verifica localStorage
  const acceptedKey = `termsAccepted_${userId}`;
  if (localStorage.getItem(acceptedKey) === "true") {
    return true;
  }

  // Luego verifica en Supabase (campo userDoc.data().termsAccepted)
  try {
    const userDocSnap = await getDoc(doc(db, "users", userId));
    if (userDocSnap.exists()) {
      const data = userDocSnap.data();
      if (data.termsAccepted) {
        localStorage.setItem(acceptedKey, "true");
        return true;
      }
    }
  } catch (e) {
    console.warn("Error comprobando términos:", e);
  }
  return false;
}

// Mostrar/Ocultar el modal de términos
export const termsModal = document.getElementById("termsModal");
const acceptCheckbox = document.getElementById("acceptTermsCheckbox");
const acceptBtn = document.getElementById("acceptTermsBtn");
const termsCloseButton = document.getElementById("termsCloseButton");
// El botón de cierre solo está disponible cuando los términos ya fueron aceptados (desde Configuración).
function setTermsClosable(canClose) {
  if (termsCloseButton) termsCloseButton.hidden = !canClose;
}

function closeTermsModal() {
  if (!termsCloseButton || termsCloseButton.hidden) return;
  termsModal.style.display = "none";
}

export function openTermsModalFromSettings() {
  if (!termsModal || !getCurrentUser()) return;
  setTermsClosable(true);
  // Desde Configuración, los términos ya fueron aceptados durante el registro.
  // La casilla queda marcada y bloqueada para que no pueda desactivarse.
  acceptCheckbox.checked = true;
  acceptCheckbox.disabled = true;
  acceptBtn.disabled = false;
  termsModal.style.display = "flex";
  elements.settingsModal?.classList.add("hidden");
  elements.settingsDetailModal?.classList.add("hidden");
}

export function iniciarTerminos() {
  termsCloseButton?.addEventListener("click", closeTermsModal);
  termsModal?.addEventListener("click", (event) => {
    if (event.target === termsModal) closeTermsModal();
  });
  acceptCheckbox.onchange = () => {
    acceptBtn.disabled = !acceptCheckbox.checked;
  };
  acceptBtn.onclick = async () => {
    const sessionUser = getCurrentUser();
    if (!sessionUser) return;
    const userRef = doc(db, "users", sessionUser.uid);
    try {
      // Guardar aceptación en Supabase
      await updateDoc(userRef, { termsAccepted: true });
      // También en localStorage para acceso rápido
      localStorage.setItem(`termsAccepted_${sessionUser.uid}`, "true");
      termsModal.style.display = "none";
      // Permite activar la aplicación normalmente
      activateTab("home");
      openGuideIfNeeded();
    } catch (e) {
      alert("Error guardando aceptación: " + e.message);
    }
  };
  // Modifica onAuthStateChanged para comprobar y requerir aceptación
  onAuthStateChanged(auth, async (user) => {
    if (user) {
      setCurrentUser(user);
      hideAuthScreen();

      // Comprobar termsAccepted para el usuario
      const accepted = await checkTermsAccepted(user.uid);
      if (!accepted) {
        // En el registro inicial la casilla debe poder marcarse manualmente.
        acceptCheckbox.checked = false;
        acceptCheckbox.disabled = false;
        acceptBtn.disabled = true;
        // Durante la aceptación obligatoria no se puede cerrar el modal sin aceptar.
        setTermsClosable(false);
        // Mostrar modal y ocultar app hasta aceptar
        // The terms dialog is inside #app, so keep its parent visible beneath the modal.
        termsModal.style.display = "flex";
        elements.app.style.display = "flex";
      } else {
        termsModal.style.display = "none";
        elements.app.style.display = "flex";
        activateTab("home");
        openGuideIfNeeded();
      }

      // Resto código ya existente...
    } else {
      setCurrentUser(null);
      document.getElementById("welcomeGuide")?.close();
      document.getElementById("usageGuide")?.close();
      stopUnreadMessageListeners();
      stopRealtimeNotificationListeners();
      showAuthScreen();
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

      // Asegura ocultar modal si hubiera y muestra nuevamente el acceso.
      termsModal.style.display = "none";
      elements.app.style.display = "flex";
      elements.authSection.classList.remove("hidden");
      showNavigation(false);
    }
  });
}
