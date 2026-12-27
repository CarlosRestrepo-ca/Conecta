// Sección de usuarios con búsqueda y estado de amistad.
import { activateTab } from "../../interfaz/navegacion.js";
import { elements } from "../../nucleo/elementos.js";
import { getCurrentUser } from "../../nucleo/estado.js";
import { isOnline } from "../../nucleo/presencia.js";
import { normalizeUserSearch } from "../../nucleo/utilidades.js";
import { db, doc, getDoc, getPeople, listPeople, searchPeople } from "../../nucleo/supabase/index.js";
import { openChat } from "../mensajes/chat.js";
import { noLeidosState } from "../mensajes/no-leidos.js";
import { refreshFriendshipViews } from "../perfil/boton-amistad.js";
import { showUserInfo } from "../perfil/perfil-publico.js";
import { renderDisplayName } from "../perfil/insignias.js";
import { acceptFriendRequest, cancelFriendRequest, sendFriendRequest } from "./solicitudes.js";

// USERS LIST & FRIEND REQUESTS & CHAT BUTTONS
const PAGE_SIZE = 40;
let renderUsersRequestId = 0;
let searchTimer = 0;

export async function renderUsers(searchTerm = "") {
  const requestId = ++renderUsersRequestId;
  const normalizedSearchTerm = normalizeUserSearch(searchTerm);
  elements.usersList.innerHTML = '<li class="view-loading" role="status">Cargando usuarios…</li>';
  const sessionUser = getCurrentUser();
  if (!sessionUser) {
    elements.usersList.textContent = "Inicia sesión para ver usuarios.";
    return;
  }
  try {
    const currentUserDoc = await getDoc(doc(db, "users", sessionUser.uid));
    if (requestId !== renderUsersRequestId) return;
    const currentUserData = currentUserDoc.exists() ? currentUserDoc.data() : {};
    const friends = currentUserData.friends || [];
    const blockedUsers = new Set(currentUserData.blockedUsers || []);
    const friendRequestsSent = [
      ...new Set([
        ...(currentUserData.friendRequestsSent || []),
        ...(currentUserData.sentFriendRequests || []),
      ]),
    ];
    const incomingFriendRequests = currentUserData.friendRequests || [];

    // Primero quienes esperan respuesta; después el resto, por partes.
    const shown = new Set();
    const createRow = (userDoc) => {
      if (shown.has(userDoc.id) || userDoc.id === sessionUser.uid || blockedUsers.has(userDoc.id))
        return null;
      shown.add(userDoc.id);
      const userData = userDoc.data();
      const profileName = String(userData.profile?.name || "").trim();
      const handle = String(
        userData.username || String(userData.email || "").split("@")[0] || "usuario",
      ).trim();
      const displayName = profileName || handle || "Usuario";
      const li = document.createElement("li");
      const identity = document.createElement("div");
      identity.className = "user-list-identity";
      const spanName = document.createElement("span");
      spanName.className = "username";
      spanName.tabIndex = 0;
      spanName.dataset.profileUserId = userDoc.id;
      spanName.setAttribute("role", "button");
      spanName.setAttribute("aria-label", `Ver perfil de ${displayName}`);

      if (isOnline(userData)) {
        const onlineCircle = document.createElement("span");
        onlineCircle.className = "online-indicator";
        onlineCircle.setAttribute("aria-label", "En línea");
        spanName.appendChild(onlineCircle);
      }

      const nameContent = document.createElement("span");
      nameContent.className = "user-name-content";
      renderDisplayName(nameContent, displayName);
      spanName.appendChild(nameContent);
      spanName.addEventListener("click", () => showUserInfo(userDoc.id));
      spanName.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          showUserInfo(userDoc.id);
        }
      });

      const handleLabel = document.createElement("small");
      handleLabel.className = "user-list-handle";
      handleLabel.textContent = `@${handle}`;
      identity.append(spanName, handleLabel);
      const unreadCountForUser = noLeidosState.cachedUnreadMessagesPerUser[userDoc.id] || 0;
      if (unreadCountForUser > 0) {
        const unreadSpan = document.createElement("span");
        unreadSpan.className = "badge";
        unreadSpan.style.marginLeft = "8px";
        unreadSpan.textContent = unreadCountForUser;
        spanName.appendChild(unreadSpan);
      }
      li.appendChild(identity);

      if (friends.includes(userDoc.id)) {
        const chatBtn = document.createElement("button");
        chatBtn.className = "chatButton";
        chatBtn.textContent = "Chat";
        chatBtn.onclick = () => {
          const name = userData.profile?.name?.trim() || userData.username || handle;
          activateTab("messages");
          openChat(name, userDoc.id);
        };
        li.appendChild(chatBtn);
      } else if (incomingFriendRequests.includes(userDoc.id)) {
        const acceptBtn = document.createElement("button");
        acceptBtn.className = "acceptFriendBtn";
        acceptBtn.textContent = "Aceptar";
        acceptBtn.onclick = async () => {
          try {
            await acceptFriendRequest(userDoc.id);
            alert("Solicitud de amistad aceptada.");
            renderUsers(searchTerm);
          } catch {
            alert("Error aceptando solicitud.");
          }
        };
        li.appendChild(acceptBtn);
      } else if (friendRequestsSent.includes(userDoc.id)) {
        const sentBtn = document.createElement("button");
        sentBtn.className = "friendBtn";
        sentBtn.type = "button";
        sentBtn.textContent = "Enviada";
        sentBtn.setAttribute("aria-label", `Solicitud enviada a ${displayName}`);
        sentBtn.setAttribute("aria-expanded", "false");
        sentBtn.onclick = async () => {
          if (sentBtn.textContent === "Enviada") {
            sentBtn.textContent = "Cancelar solicitud";
            sentBtn.setAttribute("aria-expanded", "true");
            return;
          }
          sentBtn.disabled = true;
          try {
            await cancelFriendRequest(userDoc.id);
            await refreshFriendshipViews(userDoc.id);
          } catch (error) {
            sentBtn.disabled = false;
            sentBtn.textContent = "Enviada";
            sentBtn.setAttribute("aria-expanded", "false");
            alert("No se pudo cancelar la solicitud: " + error.message);
          }
        };
        li.appendChild(sentBtn);
      } else {
        const addBtn = document.createElement("button");
        addBtn.className = "friendBtn";
        addBtn.textContent = "Añadir";

        addBtn.onclick = async () => {
          addBtn.disabled = true;
          try {
            await sendFriendRequest(userDoc.id);
            await refreshFriendshipViews(userDoc.id);
          } catch (error) {
            addBtn.disabled = false;
            alert("Error enviando solicitud: " + error.message);
          }
        };
        li.appendChild(addBtn);
      }
      return li;
    };

    const addRows = (people) => elements.usersList.append(...people.map(createRow).filter(Boolean));
    if (normalizedSearchTerm) {
      const found = await searchPeople(normalizedSearchTerm, { max: PAGE_SIZE });
      if (requestId !== renderUsersRequestId) return;
      elements.usersList.innerHTML = "";
      addRows(found);
    } else {
      const [requests, firstPage] = await Promise.all([
        getPeople(incomingFriendRequests),
        listPeople({ size: PAGE_SIZE }),
      ]);
      if (requestId !== renderUsersRequestId) return;
      elements.usersList.innerHTML = "";
      addRows([...requests.values(), ...firstPage]);
      if (firstPage.length === PAGE_SIZE)
        addMoreButton(
          (from) => listPeople({ from, size: PAGE_SIZE }),
          (people) => requestId === renderUsersRequestId && addRows(people),
        );
    }
    if (!elements.usersList.children.length) {
      const emptyMessage = document.createElement("li");
      emptyMessage.textContent = normalizedSearchTerm
        ? "No se encontraron personas con ese nombre."
        : "No hay personas para mostrar.";
      elements.usersList.appendChild(emptyMessage);
    }
  } catch (error) {
    console.error("Error cargando usuarios:", error);
    if (requestId === renderUsersRequestId) {
      elements.usersList.textContent =
        "No se pudieron cargar los usuarios. Comprueba tu conexión e inténtalo de nuevo.";
    }
  }
}

// Botón para seguir viendo personas sin cargar toda la lista de una vez.
function addMoreButton(loadPage, showPage) {
  const item = document.createElement("li");
  item.className = "users-more";
  const button = document.createElement("button");
  button.type = "button";
  button.className = "load-more-button";
  button.textContent = "Mostrar más personas";
  let from = PAGE_SIZE;
  button.addEventListener("click", async () => {
    button.disabled = true;
    try {
      const people = await loadPage(from);
      from += PAGE_SIZE;
      item.remove();
      if (showPage(people) !== false && people.length === PAGE_SIZE) elements.usersList.append(item);
    } catch (error) {
      alert("No se pudieron cargar más personas: " + error.message);
    } finally {
      button.disabled = false;
    }
  });
  item.append(button);
  elements.usersList.append(item);
}

export function iniciarListaAmigos() {
  elements.searchUser.oninput = () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => renderUsers(elements.searchUser.value), 300);
  };
}
