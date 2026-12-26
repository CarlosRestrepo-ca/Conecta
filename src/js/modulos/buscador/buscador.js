// Buscador general de personas y publicaciones.
import { activateTab } from "../../interfaz/navegacion.js";
import { elements } from "../../nucleo/elementos.js";
import { setImageWithFallback } from "../../nucleo/imagenes.js";
import { appState, getCurrentUser } from "../../nucleo/estado.js";
import { normalizeSearchText } from "../../nucleo/utilidades.js";
import { collection, db, doc, getDoc, getDocs, updateDoc } from "../../nucleo/supabase/index.js";
import { showUserInfo } from "../perfil/perfil-publico.js";
import { renderDisplayName } from "../perfil/insignias.js";

// Búsqueda rápida del encabezado: nombres parciales y publicaciones por fecha.
let globalSearchTimer;
let globalUsersCache = null;
function clearGlobalSearchResults() {
  if (elements.globalSearchResults) elements.globalSearchResults.innerHTML = "";
}

function renderGlobalSearchMessage(text) {
  if (!elements.globalSearchResults) return;
  elements.globalSearchResults.innerHTML = "";
  const message = document.createElement("p");
  message.className = "global-search-empty";
  message.textContent = text;
  elements.globalSearchResults.appendChild(message);
}

async function loadGlobalUsers() {
  if (!globalUsersCache) {
    const snapshot = await getDocs(collection(db, "users"));
    globalUsersCache = snapshot.docs.map((userDoc) => ({ id: userDoc.id, data: userDoc.data() }));
  }
  return globalUsersCache;
}

async function searchGlobalPeople(value) {
  const term = normalizeSearchText(value);
  if (!term) {
    clearGlobalSearchResults();
    return;
  }

  try {
    const users = await loadGlobalUsers();
    const matches = users
      .filter(({ id, data }) => {
        if (id === getCurrentUser()?.uid) return false;
        const profileName = data.profile?.name || "";
        const username = data.username || "";
        if ((appState.profile?.blockedUsers || []).includes(id)) return false;
        return (
          normalizeSearchText(profileName).includes(term) || normalizeSearchText(username).includes(term)
        );
      })
      .slice(0, 12);

    if (!matches.length) {
      renderGlobalSearchMessage("No se encontraron personas.");
      return;
    }

    elements.globalSearchResults.innerHTML = "";
    matches.forEach(({ id, data }) => {
      const profile = data.profile || {};
      const row = document.createElement("div");
      row.className = "global-search-result";
      row.setAttribute("role", "option");

      const avatar = document.createElement("img");
      setImageWithFallback(avatar, profile.photo);
      avatar.alt = "";
      const info = document.createElement("div");
      info.className = "global-search-result-info";
      const name = document.createElement("strong");
      name.dataset.profileUserId = id;
      renderDisplayName(name, profile.name || data.username || "Usuario");
      const username = document.createElement("small");
      username.textContent = `@${data.username || "usuario"}`;
      info.append(name, username);

      const action = document.createElement("button");
      action.type = "button";
      const isFriend = Boolean(getCurrentUser() && (appState.profile?.friends || []).includes(id));
      action.textContent = isFriend ? "Chat" : "Añadir";
      action.onclick = async (event) => {
        event.stopPropagation();
        if (isFriend) {
          clearGlobalSearchResults();
          elements.globalPersonSearch.value = "";
          activateTab("messages");
          setTimeout(async () => {
            const targetUser = await getDoc(doc(db, "users", id));
            const targetData = targetUser.exists() ? targetUser.data() : {};
            const targetName = targetData.profile?.name || targetData.username || "";
            const conversationButton = [...(elements.usersInMessages?.querySelectorAll("button") || [])].find(
              (button) => normalizeSearchText(button.textContent).includes(normalizeSearchText(targetName)),
            );
            if (conversationButton) conversationButton.click();
          }, 150);
        } else {
          await sendFriendRequestFromSearch(id, action);
        }
      };

      row.onclick = () => showUserInfo(id);
      row.append(avatar, info, action);
      elements.globalSearchResults.appendChild(row);
    });
  } catch (error) {
    console.error("Error buscando personas:", error);
    renderGlobalSearchMessage("No se pudo realizar la búsqueda.");
  }
}

async function sendFriendRequestFromSearch(uid, button) {
  const sessionUser = getCurrentUser();
  if (!sessionUser) return alert("Debes iniciar sesión para añadir personas.");
  button.disabled = true;
  button.textContent = "Enviando…";
  try {
    const targetRef = doc(db, "users", uid);
    const currentRef = doc(db, "users", sessionUser.uid);
    const [targetSnap, currentSnap] = await Promise.all([getDoc(targetRef), getDoc(currentRef)]);
    const targetData = targetSnap.exists() ? targetSnap.data() : {};
    const currentData = currentSnap.exists() ? currentSnap.data() : {};
    const targetFriends = new Set(targetData.friends || []);
    const targetRequests = new Set(targetData.friendRequests || []);
    if (targetFriends.has(sessionUser.uid) || targetRequests.has(sessionUser.uid)) {
      button.textContent = "Enviada";
      return;
    }
    await updateDoc(targetRef, { friendRequests: [...targetRequests, sessionUser.uid] });
    await updateDoc(currentRef, {
      sentFriendRequests: [...new Set([...(currentData.sentFriendRequests || []), uid])],
    });
    button.textContent = "Enviada";
  } catch (error) {
    button.disabled = false;
    button.textContent = "Añadir";
    alert("No se pudo enviar la solicitud: " + error.message);
  }
}

function setupGlobalSearch() {
  if (!elements.globalPersonSearch) return;
  elements.globalPersonSearch.addEventListener("input", () => {
    clearTimeout(globalSearchTimer);
    globalSearchTimer = setTimeout(() => searchGlobalPeople(elements.globalPersonSearch.value), 120);
  });
  elements.globalPersonSearch.addEventListener("focus", () => {
    if (elements.globalPersonSearch.value.trim()) searchGlobalPeople(elements.globalPersonSearch.value);
  });
  elements.globalPostDateSearch?.addEventListener("change", () => {
    const date = elements.globalPostDateSearch.value;
    elements.globalPersonSearch.value = "";
    activateTab("home");

    const applyDateFilter = () => {
      const posts = [...elements.postsContainer.querySelectorAll(".post")];
      posts.forEach((post) => {
        const postDate = post.querySelector(".post-date")?.dataset.date || "";
        post.hidden = Boolean(date) && postDate !== date;
      });
    };

    // Espera a que el listener de Supabase pinte las publicaciones.
    requestAnimationFrame(() => setTimeout(applyDateFilter, 650));
  });
  document.addEventListener("click", (event) => {
    if (!event.target.closest("#desktopSearch")) clearGlobalSearchResults();
  });
}

export function iniciarBuscador() {
  setupGlobalSearch();
}
