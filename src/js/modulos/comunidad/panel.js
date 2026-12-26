// Panel de vida universitaria y su puesta en marcha al iniciar sesión.
import { $ } from "../../nucleo/dom.js";
import { auth, onAuthStateChanged } from "../../nucleo/supabase/index.js";
import { renderBlockedUsers } from "../moderacion/moderacion.js";
import { loadEvents } from "../eventos/eventos.js";
import { closeGroupChat } from "../grupos/chat.js";
import { closeStoryViewer, storyViewerIndex } from "../historias/visor.js";
import {
  historiasState,
  loadStories,
  storyCountSubscriptions,
  storyExpiryTimer,
  watchStories,
} from "../historias/historias.js";
import { escribiendoState } from "../mensajes/escribiendo.js";
import { communityState } from "./comun.js";

const panel = $("campusFeatures");
const openButton = $("btnCampusFeatures");
function showPanel() {
  if (!communityState.activeUser) return;
  $("settingsModal")?.classList.add("hidden");
  $("settingsDetailModal")?.classList.add("hidden");
  window.activateTab?.("home");
  panel.classList.remove("hidden");
  [
    "homeSection",
    "postSection",
    "usersSection",
    "profileSection",
    "notificationsSection",
    "messagesSection",
    "userInfoSection",
  ].forEach((id) => $(id)?.classList.add("hidden"));
  refreshCampusLists();
  renderBlockedUsers();
}

function closePanel() {
  panel.classList.add("hidden");
  if (communityState.activeUser) {
    $("homeSection")?.classList.remove("hidden");
    $("postSection")?.classList.remove("hidden");
    window.activateTab?.("home");
  }
  if (storyExpiryTimer) clearTimeout(storyExpiryTimer);
}

function refreshCampusLists() {
  loadStories();
  loadEvents();
}

export function iniciarPanelComunidad() {
  openButton?.addEventListener("click", showPanel);
  $("closeCampusFeatures")?.addEventListener("click", closePanel);
  onAuthStateChanged(auth, (user) => {
    communityState.activeUser = user;
    if (openButton) openButton.classList.toggle("hidden", !user);
    if (!user) {
      closePanel();
      closeGroupChat();
      if (escribiendoState.unsubscribeTyping) escribiendoState.unsubscribeTyping();
      escribiendoState.unsubscribeTyping = null;
      if (historiasState.unsubscribeStoryFeed) historiasState.unsubscribeStoryFeed();
      historiasState.unsubscribeStoryFeed = null;
      storyCountSubscriptions.forEach((unsubscribe) => unsubscribe());
      storyCountSubscriptions.clear();
      if (storyViewerIndex >= 0) closeStoryViewer();
      return;
    }
    watchStories();
    loadStories();
    if (!panel.classList.contains("hidden")) {
      refreshCampusLists();
      renderBlockedUsers();
    }
  });
}
