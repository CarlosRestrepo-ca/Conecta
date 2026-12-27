// Botones de mensaje y amistad en el perfil público.
import { icono } from "../../interfaz/iconos.js";
import { activateTab, activeTab } from "../../interfaz/navegacion.js";
import { elements } from "../../nucleo/elementos.js";
import { appState, getCurrentUser } from "../../nucleo/estado.js";
import { db, doc, getDoc, onSnapshot } from "../../nucleo/supabase/index.js";
import { openChat } from "../mensajes/chat.js";
import {
  acceptFriendRequest,
  cancelFriendRequest,
  removeFriend,
  sendFriendRequest,
} from "../amigos/solicitudes.js";
import { renderUsers } from "../amigos/lista.js";

// Escuchas en tiempo real del botón de amistad del perfil público.
let friendButtonUnsubscribers = [];
export function stopFriendButtonListeners() {
  friendButtonUnsubscribers.forEach((unsubscribe) => unsubscribe());
  friendButtonUnsubscribers = [];
}

const FRIEND_ICONS = { add: "sumar", friends: "amistad", accept: "amistad", sent: "reloj" };
function paintFriendButton(button, label, action) {
  const text = document.createElement("span");
  text.textContent = label;
  button.innerHTML = icono(FRIEND_ICONS[action]);
  button.append(text);
  button.dataset.friendAction = action;
  delete button.dataset.confirming;
}

export async function updatePublicProfileActions(uid, userData) {
  const actions = elements.userInfoActions;
  const messageBtn = elements.userInfoMessageBtn;
  const friendBtn = elements.userInfoFriendBtn;
  if (!actions || !messageBtn || !friendBtn) return;
  const sessionUser = getCurrentUser();
  const isOwnProfile = uid === sessionUser?.uid;
  actions.hidden = isOwnProfile;
  stopFriendButtonListeners();
  if (isOwnProfile) return;

  messageBtn.onclick = () => {
    const displayName = userData.profile?.name?.trim() || userData.username || "Usuario";
    elements.userInfoSection.classList.add("hidden");
    activateTab("messages");
    openChat(displayName, uid);
  };

  // Escucha el perfil de ambas personas: el botón cambia solo cuando la otra persona responde.
  const onChange = () => syncPublicProfileFriendButton(uid);
  friendButtonUnsubscribers = [
    onSnapshot(doc(db, "users", uid), onChange),
    onSnapshot(doc(db, "users", sessionUser.uid), onChange),
  ];
}

// Estados: Añadir → Cancelar solicitud (enviada) → Amigos; Aceptar solicitud solo si me llegó una.
async function syncPublicProfileFriendButton(uid) {
  const friendBtn = elements.userInfoFriendBtn;
  const sessionUser = getCurrentUser();
  const section = elements.userInfoSection;
  if (!friendBtn || !sessionUser || section.dataset.userId !== uid || section.classList.contains("hidden")) {
    stopFriendButtonListeners();
    return;
  }
  const [currentSnap, targetSnap] = await Promise.all([
    getDoc(doc(db, "users", sessionUser.uid)),
    getDoc(doc(db, "users", uid)),
  ]);
  if (!currentSnap.exists() || !targetSnap.exists() || section.dataset.userId !== uid) return;
  const currentData = currentSnap.data();
  const targetData = targetSnap.data();
  appState.profile = currentData;

  const isFriend = (currentData.friends || []).includes(uid);
  // Solicitud recibida: la otra persona me la envió (está en mi lista de entrantes).
  const requestReceived = (currentData.friendRequests || []).includes(uid);
  // Solicitud enviada: está en mis listas de enviadas o en la lista de entrantes de la otra persona.
  const requestSent =
    [
      ...new Set([...(currentData.friendRequestsSent || []), ...(currentData.sentFriendRequests || [])]),
    ].includes(uid) || (targetData.friendRequests || []).includes(sessionUser.uid);

  let label = "Añadir";
  let action = "add";
  if (isFriend) {
    label = "Amigos";
    action = "friends";
  } else if (requestReceived) {
    label = "Aceptar solicitud";
    action = "accept";
  } else if (requestSent) {
    label = "Cancelar solicitud";
    action = "sent";
  }

  friendBtn.disabled = false;
  paintFriendButton(friendBtn, label, action);
  friendBtn.onblur = () => {
    if (friendBtn.dataset.confirming) paintFriendButton(friendBtn, label, action);
  };
  friendBtn.onclick = async () => {
    if (friendBtn.disabled) return;
    const currentAction = friendBtn.dataset.friendAction;
    // El primer toque pide confirmar; el segundo elimina la amistad.
    if (currentAction === "friends" && !friendBtn.dataset.confirming) {
      friendBtn.lastElementChild.textContent = "Eliminar de amigos";
      friendBtn.dataset.confirming = "true";
      return;
    }
    friendBtn.disabled = true;
    try {
      if (currentAction === "friends") {
        await removeFriend(uid);
      } else if (currentAction === "accept") {
        await acceptFriendRequest(uid);
      } else if (currentAction === "sent") {
        await cancelFriendRequest(uid);
      } else {
        await sendFriendRequest(uid);
      }
      await syncPublicProfileFriendButton(uid);
    } catch (error) {
      friendBtn.disabled = false;
      alert("No se pudo actualizar la amistad: " + error.message);
    }
  };
}

export async function refreshFriendshipViews(profileUid) {
  const sessionUser = getCurrentUser();
  if (!sessionUser) return;
  const currentSnap = await getDoc(doc(db, "users", sessionUser.uid));
  if (currentSnap.exists()) appState.profile = currentSnap.data();
  if (activeTab === "users") renderUsers(elements.searchUser.value);
  if (
    elements.userInfoSection.dataset.userId === profileUid &&
    !elements.userInfoSection.classList.contains("hidden")
  ) {
    const targetSnap = await getDoc(doc(db, "users", profileUid));
    if (targetSnap.exists()) await updatePublicProfileActions(profileUid, targetSnap.data());
  }
}
