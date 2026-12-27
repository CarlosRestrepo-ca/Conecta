// Sugerencias de amistad.
import { elements } from "../../nucleo/elementos.js";
import { setImageWithFallback } from "../../nucleo/imagenes.js";
import { getCurrentUser } from "../../nucleo/estado.js";
import { db, doc, getDoc, listPeople, updateDoc } from "../../nucleo/supabase/index.js";
import { showUserInfo } from "../perfil/perfil-publico.js";
import { renderDisplayName } from "../perfil/insignias.js";

// Muestra únicamente usuarios que todavía no son amigos ni tienen una solicitud pendiente.
const MAX_SUGGESTIONS = 30;
const PAGE_SIZE = 60;
let friendSuggestionsRenderId = 0;
export async function renderFriendSuggestions() {
  const sessionUser = getCurrentUser();
  if (!elements.suggestionsList || !sessionUser) return;
  const renderId = ++friendSuggestionsRenderId;
  elements.suggestionsList.innerHTML = "";

  try {
    const currentSnap = await getDoc(doc(db, "users", sessionUser.uid));
    const currentData = currentSnap.exists() ? currentSnap.data() : {};
    const friends = new Set(currentData.friends || []);
    const blockedUsers = new Set(currentData.blockedUsers || []);
    const incomingRequests = new Set(currentData.friendRequests || []);
    const sentRequests = new Set(currentData.sentFriendRequests || []);
    // También se revisa cada usuario para excluir solicitudes que ya le enviamos.
    const canSuggest = (userDoc) => {
      if (userDoc.id === sessionUser.uid || friends.has(userDoc.id) || blockedUsers.has(userDoc.id))
        return false;
      if (incomingRequests.has(userDoc.id) || sentRequests.has(userDoc.id)) return false;

      const userData = userDoc.data();
      const otherFriends = new Set(userData.friends || []);
      const otherIncomingRequests = new Set(userData.friendRequests || []);
      const otherSentRequests = new Set(userData.sentFriendRequests || []);

      return (
        !otherFriends.has(sessionUser.uid) &&
        !otherIncomingRequests.has(sessionUser.uid) &&
        !otherSentRequests.has(sessionUser.uid)
      );
    };
    // Empieza por las cuentas más recientes y se detiene al completar las sugerencias.
    const found = new Map();
    for (let page = 0; page < 4 && found.size < MAX_SUGGESTIONS; page++) {
      const people = await listPeople({ from: page * PAGE_SIZE, size: PAGE_SIZE, newest: true });
      people.filter(canSuggest).forEach((person) => found.set(person.id, person));
      if (people.length < PAGE_SIZE) break;
    }
    const candidates = [...found.values()].slice(0, MAX_SUGGESTIONS);

    // Si otra actualización terminó después, no debe volver a pintar la lista.
    if (renderId !== friendSuggestionsRenderId) return;

    if (!candidates.length) {
      elements.suggestionsList.innerHTML =
        '<p class="suggestions-empty">No hay nuevas sugerencias por ahora.</p>';
      return;
    }

    const renderedSuggestionIds = new Set();
    const suggestionsFragment = document.createDocumentFragment();
    candidates.forEach((userDoc) => {
      if (renderedSuggestionIds.has(userDoc.id)) return;
      renderedSuggestionIds.add(userDoc.id);

      const data = userDoc.data();
      const profile = data.profile || {};
      const card = document.createElement("article");
      card.className = "suggestion-card";
      const avatar = document.createElement("img");
      setImageWithFallback(avatar, profile.photo);
      avatar.alt = "";
      avatar.loading = "lazy";
      const info = document.createElement("div");
      info.className = "suggestion-info";
      const name = document.createElement("button");
      name.className = "suggestion-name";
      name.dataset.profileUserId = userDoc.id;
      renderDisplayName(name, profile.name || data.username || "Usuario");
      name.onclick = () => showUserInfo(userDoc.id);
      const username = document.createElement("small");
      username.textContent = `@${data.username || "usuario"}`;
      const add = document.createElement("button");
      add.className = "suggestion-add friendBtn";
      add.textContent = "Añadir";
      add.onclick = async () => {
        add.disabled = true;
        add.textContent = "Enviando…";
        try {
          const targetRef = doc(db, "users", userDoc.id);
          const targetSnap = await getDoc(targetRef);
          const targetData = targetSnap.exists() ? targetSnap.data() : {};
          const targetFriends = new Set(targetData.friends || []);
          const targetRequests = new Set(targetData.friendRequests || []);
          const targetSentRequests = new Set(targetData.sentFriendRequests || []);

          if (
            targetFriends.has(sessionUser.uid) ||
            targetRequests.has(sessionUser.uid) ||
            targetSentRequests.has(sessionUser.uid)
          ) {
            card.remove();
            return;
          }

          await updateDoc(targetRef, {
            friendRequests: [...targetRequests, sessionUser.uid],
          });

          // Registrar también la solicitud enviada para no volver a sugerir a esta persona.
          const currentRef = doc(db, "users", sessionUser.uid);
          await updateDoc(currentRef, {
            sentFriendRequests: [...new Set([...(currentData.sentFriendRequests || []), userDoc.id])],
          });

          card.remove();
        } catch (error) {
          add.disabled = false;
          add.textContent = "Añadir";
          alert("No se pudo enviar la solicitud: " + error.message);
        }
      };
      info.append(name, username);
      card.append(avatar, info, add);
      suggestionsFragment.appendChild(card);
    });
    elements.suggestionsList.appendChild(suggestionsFragment);
  } catch (error) {
    elements.suggestionsList.innerHTML =
      '<p class="suggestions-empty">No se pudieron cargar las sugerencias.</p>';
    console.error("Error cargando sugerencias:", error);
  }
}
