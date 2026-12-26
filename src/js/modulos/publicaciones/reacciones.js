// Selector, resumen y lista de reacciones.
import { getUserName } from "../../nucleo/usuarios.js";
import { elements } from "../../nucleo/elementos.js";
import { getCurrentUser } from "../../nucleo/estado.js";
import { db, doc, updateDoc } from "../../nucleo/supabase/index.js";

// Reacciones disponibles y recursos para identificar visualmente las cuentas verificadas.
const reactionEmojis = ["❤️", "😢", "🤣", "😡", "🙏🏻", "🤗", "😲"];
export function setupPressReaction(postDiv, postId, postData) {
  let popup;
  let popupVisible = false;
  let pressTimeout;

  const showPopup = () => {
    if (popupVisible) return;
    popup = document.createElement("div");
    popup.className = "reaction-popup";
    reactionEmojis.forEach((emoji) => {
      const btn = document.createElement("button");
      btn.textContent = emoji;
      btn.title = emoji;
      btn.addEventListener("click", async () => {
        const sessionUser = getCurrentUser();
        if (!sessionUser) return alert("Inicia sesión para reaccionar.");
        try {
          const postRef = doc(db, "posts", postId);
          const currentReactions = postData.reactions || {};
          const updatedReactions = { ...currentReactions };
          Object.keys(updatedReactions).forEach((key) => {
            updatedReactions[key] = updatedReactions[key].filter((uid) => uid !== sessionUser.uid);
            if (updatedReactions[key].length === 0) delete updatedReactions[key];
          });
          updatedReactions[emoji] = (updatedReactions[emoji] || []).concat(sessionUser.uid);
          await updateDoc(postRef, {
            reactions: updatedReactions,
          });
          // Animación en el icono de reacción (pulso)
          reactionIcon.animate(
            [{ transform: "scale(1)" }, { transform: "scale(1.4)" }, { transform: "scale(1)" }],
            { duration: 400, easing: "ease-in-out" },
          );
          closePopup();
        } catch (e) {
          alert("Error al reaccionar: " + e.message);
        }
      });
      popup.appendChild(btn);
    });
    postDiv.appendChild(popup);

    // Keep the reaction picker beside its trigger and inside the post's horizontal bounds.
    const postRect = postDiv.getBoundingClientRect();
    const triggerRect = reactionIcon.getBoundingClientRect();
    const popupWidth = popup.offsetWidth;
    const popupHeight = popup.offsetHeight;
    const gap = 8;
    let left = triggerRect.right - postRect.left + gap;
    if (left + popupWidth > postRect.width - gap) {
      left = triggerRect.left - postRect.left - popupWidth - gap;
    }
    left = Math.max(gap, Math.min(left, postRect.width - popupWidth - gap));
    let top = triggerRect.top - postRect.top + (triggerRect.height - popupHeight) / 2;
    const feed = postDiv.closest("#homeFeedColumn");
    if (feed && getComputedStyle(feed).overflowY === "auto") {
      const feedRect = feed.getBoundingClientRect();
      const minTop = feedRect.top - postRect.top + gap;
      const maxTop = feedRect.bottom - postRect.top - popupHeight - gap;
      if (maxTop >= minTop) top = Math.max(minTop, Math.min(top, maxTop));
    }
    popup.style.left = `${left}px`;
    popup.style.top = `${top}px`;
    popupVisible = true;
  };

  const closePopup = () => {
    if (popup) {
      popup.remove();
      popup = null;
      popupVisible = false;
    }
  };

  let reactionIcon;

  return {
    setReactionIcon(el) {
      reactionIcon = el;
    },
    onPointerDown() {
      // Mostrar popup tras 500ms de presionar
      pressTimeout = setTimeout(() => {
        showPopup();
      }, 500);
    },
    onPointerUp() {
      clearTimeout(pressTimeout);
      // No cerrar popup aquí para que permanezca visible
    },
    onPointerLeave() {
      clearTimeout(pressTimeout);
      // NO cerrar popup al salir del área para que permanezca visible hasta selección
    },
  };
}

// Normaliza las reacciones únicamente para mostrarlas; los datos guardados no se modifican.
function getUniquePostReactions(reactions) {
  const normalized = {};
  const seenUsers = new Set();

  if (!reactions || typeof reactions !== "object" || Array.isArray(reactions)) return normalized;

  Object.entries(reactions).forEach(([emoji, userIds]) => {
    if (typeof emoji !== "string" || !emoji.trim() || !Array.isArray(userIds)) return;
    const uniqueIds = [];
    userIds.forEach((uid) => {
      if (typeof uid !== "string" || !uid.trim() || seenUsers.has(uid)) return;
      seenUsers.add(uid);
      uniqueIds.push(uid);
    });
    if (uniqueIds.length) normalized[emoji] = uniqueIds;
  });

  return normalized;
}

// Muestra solo los emojis recibidos y un contador total pulsable.
export function createReactionsSummary(postId, postData) {
  const container = document.createElement("div");
  container.className = "post-reactions-summary";
  container.setAttribute("role", "group");
  container.setAttribute("aria-label", "Reacciones de la publicación");

  const reactions = getUniquePostReactions(postData?.reactions);
  const total = Object.values(reactions).reduce((sum, userIds) => sum + userIds.length, 0);
  const totalButton = document.createElement("button");
  totalButton.type = "button";
  totalButton.className = "post-reaction-total";
  totalButton.textContent = String(total);
  totalButton.setAttribute("aria-label", `Ver las ${total} reacciones y quién reaccionó`);
  totalButton.title = "Ver todas las reacciones y quién reaccionó";
  totalButton.addEventListener("click", () => showReactionsView(postId, reactions));

  Object.entries(reactions).forEach(([emoji, userIds]) => {
    const chip = document.createElement("button");
    chip.type = "button";
    chip.className = "post-reaction-chip";
    chip.setAttribute("aria-label", `Ver las ${userIds.length} reacciones ${emoji}`);
    chip.title = `Ver las reacciones ${emoji}`;
    chip.textContent = emoji;
    chip.addEventListener("click", () => showReactionsView(postId, reactions, emoji));
    container.appendChild(chip);
  });

  container.appendChild(totalButton);
  return container;
}

let reactionsViewGeneration = 0;
let reactionsViewReturnFocus = null;
function closeReactionsView() {
  reactionsViewGeneration++;
  elements.reactionsViewModal.classList.add("hidden");
  if (reactionsViewReturnFocus?.isConnected) reactionsViewReturnFocus.focus();
  reactionsViewReturnFocus = null;
}

// Presenta los nombres y la reacción específica que dio cada persona.
async function showReactionsView(postId, reactions, selectedEmoji) {
  const generation = ++reactionsViewGeneration;
  const description = document.getElementById("reactionsViewDescription");
  const entries = Object.entries(getUniquePostReactions(reactions))
    .filter(([emoji]) => !selectedEmoji || emoji === selectedEmoji)
    .flatMap(([emoji, userIds]) => userIds.map((uid) => ({ emoji, uid })));

  const totalReactions = entries.length;
  description.textContent = selectedEmoji
    ? `Personas que reaccionaron con ${selectedEmoji} (${totalReactions})`
    : `${totalReactions} ${totalReactions === 1 ? "persona ha reaccionado" : "personas han reaccionado"} a esta publicación`;
  document.getElementById("reactionsViewTitle").textContent = selectedEmoji
    ? `Reacciones ${selectedEmoji}`
    : "Todas las reacciones";
  elements.reactionsViewList.replaceChildren();
  elements.reactionsViewList.setAttribute("aria-busy", "true");
  elements.reactionsViewModal.classList.remove("hidden");
  reactionsViewReturnFocus = document.activeElement;
  elements.closeReactionsViewBtn.focus();

  if (!entries.length) {
    elements.reactionsViewList.removeAttribute("aria-busy");
    elements.reactionsViewList.innerHTML =
      '<li class="reactions-empty">Todavía no hay reacciones para mostrar.</li>';
    return;
  }

  try {
    const people = await Promise.all(
      entries.map(async ({ emoji, uid }) => ({
        emoji,
        uid,
        name: await getUserName(uid),
      })),
    );
    if (generation !== reactionsViewGeneration) return;

    const fragment = document.createDocumentFragment();
    people.forEach(({ emoji, uid, name }) => {
      const row = document.createElement("li");
      row.className = "reaction-person-row";
      const personName = document.createElement("span");
      personName.className = "reaction-person-name";
      personName.dataset.profileUserId = uid;
      personName.textContent = name;
      const reaction = document.createElement("span");
      reaction.className = "reaction-person-emoji";
      reaction.setAttribute("aria-label", `Reaccionó con ${emoji}`);
      reaction.textContent = emoji;
      row.append(personName, reaction);
      fragment.appendChild(row);
    });
    elements.reactionsViewList.replaceChildren(fragment);
  } catch {
    if (generation === reactionsViewGeneration) {
      elements.reactionsViewList.innerHTML =
        '<li class="reactions-empty">No se pudieron cargar las reacciones.</li>';
    }
  } finally {
    if (generation === reactionsViewGeneration) elements.reactionsViewList.removeAttribute("aria-busy");
  }
}

export function iniciarReacciones() {
  elements.closeReactionsViewBtn.onclick = closeReactionsView;
  elements.reactionsViewModal.addEventListener("click", (event) => {
    if (event.target.dataset.closeReactions === "true") closeReactionsView();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !elements.reactionsViewModal.classList.contains("hidden")) {
      closeReactionsView();
    }
  });
}
