// Cambio entre secciones y barra de navegación.
import { conversacionesState, renderConversations } from "../modulos/mensajes/conversaciones.js";
import { clearChatMessages } from "../modulos/mensajes/chat.js";
import { renderUsers } from "../modulos/amigos/lista.js";
import { termsModal } from "../modulos/cuenta/terminos.js";
import { loadNotifications } from "../modulos/notificaciones/notificaciones.js";
import { stopFriendButtonListeners } from "../modulos/perfil/boton-amistad.js";
import { loadProfile } from "../modulos/perfil/mi-perfil.js";
import { renderFriendSuggestions } from "../modulos/amigos/sugerencias.js";
import { startPostsListener, stopPostsListener } from "../modulos/publicaciones/feed.js";
import { closeSettingsDetail } from "../modulos/ajustes/detalle.js";
import { elements } from "../nucleo/elementos.js";
import { closeVerificationNotice, verificationNotice } from "../modulos/perfil/insignias.js";
import { chatState } from "../modulos/mensajes/estado-chat.js";
import { cancelViewListeners, getCurrentUser } from "../nucleo/estado.js";
import { closeImageLightbox } from "./visor-imagenes.js";

// Navegación principal: conserva la pestaña activa y la anterior para restaurarla al cerrar paneles.
export let activeTab = "home";
export let previousTab = "home";
export function activateTab(tab) {
  if (tab !== activeTab) previousTab = activeTab;
  activeTab = tab;
  window.activateTab = activateTab;
  // Al salir del inicio se cancela el listener del feed; al volver se vuelve a crear.
  if (tab !== "home") cancelViewListeners("feed");

  elements.btnHome.classList.remove("active");
  elements.btnUsers.classList.remove("active");
  elements.btnProfile.classList.remove("active");
  elements.btnNotifications.classList.remove("active");
  elements.btnMessages.classList.remove("active");

  elements.homeSection.classList.add("hidden");
  elements.usersSection.classList.add("hidden");
  elements.profileSection.classList.add("hidden");
  elements.notificationsSection.classList.add("hidden");
  elements.messagesSection.classList.add("hidden");
  elements.userInfoSection.classList.add("hidden");
  elements.reactionsViewModal.classList.add("hidden"); // close reactions view when switching tabs

  // Keep a chat opened just before switching to Messages; clean it only when leaving that tab.
  if (tab !== "messages") {
    if (previousTab === "messages") {
      if (chatState.unsubscribeMessages) {
        chatState.unsubscribeMessages();
        chatState.unsubscribeMessages = null;
      }
      // Cancela los contadores por conversación creados al abrir Mensajes; el badge global sigue con startUnreadMessageListeners.
      if (conversacionesState.unsubscribeUnreadMessagesListeners) {
        conversacionesState.unsubscribeUnreadMessagesListeners.forEach((unsubscribe) => unsubscribe());
        conversacionesState.unsubscribeUnreadMessagesListeners = null;
      }
      clearChatMessages();
    }
    chatState.chatWithUser = null;
  }

  switch (tab) {
    case "home":
      elements.btnHome.classList.add("active");
      elements.homeSection.classList.remove("hidden");
      if (getCurrentUser()) startPostsListener();
      else stopPostsListener();
      if (getCurrentUser()) {
        elements.postSection.classList.remove("hidden");
        renderFriendSuggestions();
      } else {
        elements.postSection.classList.add("hidden");
      }
      break;
    case "users":
      elements.btnUsers.classList.add("active");
      elements.usersSection.classList.remove("hidden");
      stopPostsListener();
      elements.postSection.classList.add("hidden");
      renderUsers(elements.searchUser.value.trim()); // ensures real-time refresh
      break;
    case "profile":
      elements.btnProfile.classList.add("active");
      elements.profileSection.classList.remove("hidden");
      stopPostsListener();
      elements.postSection.classList.add("hidden");
      loadProfile();
      break;
    case "notifications":
      elements.btnNotifications.classList.add("active");
      elements.notificationsSection.classList.remove("hidden");
      stopPostsListener();
      elements.postSection.classList.add("hidden");
      loadNotifications();
      break;
    case "messages":
      elements.btnMessages.classList.add("active");
      elements.messagesSection.classList.remove("hidden");
      stopPostsListener();
      elements.postSection.classList.add("hidden");
      renderConversations();
      break;
  }
}

// Conecta cada botón de la barra superior con su vista y cada botón de cierre con la vista previa.
// Cierra todas las ventanas flotantes abiertas antes de mostrar otra sección.
export function closeAllOpenWindows() {
  const hide = (el) => el?.classList.add("hidden");
  hide(elements.settingsMenu);
  hide(elements.manualModal);
  hide(elements.settingsModal);
  closeSettingsDetail();
  hide(elements.reactionsViewModal);
  if (elements.userInfoSection && !elements.userInfoSection.classList.contains("hidden")) {
    stopFriendButtonListeners();
    hide(elements.userInfoSection);
  }
  if (
    document.getElementById("imageLightbox") &&
    !document.getElementById("imageLightbox").classList.contains("hidden")
  )
    closeImageLightbox();
  hide(document.getElementById("birthdayModal"));
  hide(document.getElementById("academicAssistantModal"));
  if (!verificationNotice.hidden) closeVerificationNotice();
  // Los términos obligatorios no se cierran hasta que se acepten.
  const termsCloseButton = document.getElementById("termsCloseButton");
  if (termsModal && termsCloseButton && !termsCloseButton.hidden) termsModal.style.display = "none";
  // Grupos de CIPAS: usa su propio botón de volver para restaurar el contenido.
  document.querySelector("#cipasWindow:not(.hidden) .cipas-window-back")?.click();
}

function navigateTo(tab) {
  closeAllOpenWindows();
  activateTab(tab);
}

export function showNavigation(show) {
  const navButtons = [
    elements.btnHome,
    elements.btnNotifications,
    elements.btnUsers,
    elements.btnProfile,
    elements.btnMessages,
    elements.btnSettings,
  ];
  navButtons.forEach((btn) => {
    btn.style.display = show ? "" : "none";
  });
}

export function iniciarNavegacion() {
  elements.btnHome.onclick = () => navigateTo("home");
  elements.btnUsers.onclick = () => navigateTo("users");
  elements.btnProfile.onclick = () => navigateTo("profile");
  elements.btnNotifications.onclick = () => navigateTo("notifications");
  elements.btnMessages.onclick = () => navigateTo("messages");
  elements.closeUsersBtn.onclick = () => activateTab(previousTab || "home");
  elements.closeNotificationsBtn.onclick = () => activateTab(previousTab || "home");
  elements.closeProfileBtn.onclick = () => activateTab(previousTab || "home");
  elements.closeHomeBtn.onclick = () => activateTab(previousTab || "home");
}
