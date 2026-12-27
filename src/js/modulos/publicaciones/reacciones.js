// Botones de reaccionar, comentar y compartir, y lista de personas que reaccionaron.
import { icono } from "../../interfaz/iconos.js";
import { crearAvatar } from "../../nucleo/avatar.js";
import { getUserName } from "../../nucleo/usuarios.js";
import { elements } from "../../nucleo/elementos.js";
import { getCurrentUser } from "../../nucleo/estado.js";
import { db, doc, updateDoc } from "../../nucleo/supabase/index.js";

const reactionEmojis = ["❤️", "🤗", "🤣", "😲", "😢", "😡", "🙏🏻"];
const REACTION_NAMES = {
  "❤️": "Me encanta",
  "🤗": "Me importa",
  "🤣": "Me divierte",
  "😲": "Me asombra",
  "😢": "Me entristece",
  "😡": "Me enoja",
  "🙏🏻": "Gracias",
};

function actionButton(name, label) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "pb-accion";
  button.innerHTML = `<span class="pb-accion-icono">${icono(name)}</span><span>${label}</span>`;
  return button;
}

// Resumen de reacciones y comentarios, y botones de reaccionar, comentar y compartir.
export function createReactionBar(postDiv, postId, { onComment, onShowComments, onShare }) {
  const area = document.createElement("div");
  area.className = "pb-social";
  const summary = document.createElement("div");
  summary.className = "pb-resumen";
  const commentCount = document.createElement("button");
  commentCount.type = "button";
  commentCount.className = "pb-contador";
  commentCount.hidden = true;
  commentCount.addEventListener("click", onShowComments);
  const actions = document.createElement("div");
  actions.className = "pb-acciones";
  const reactWrap = document.createElement("div");
  reactWrap.className = "pb-reaccionar";
  const reactButton = actionButton("corazon", "Me encanta");
  reactButton.title = "Mantén presionado para elegir una reacción";
  const commentButton = actionButton("comentar", "Comentar");
  commentButton.addEventListener("click", onComment);
  const shareButton = actionButton("compartir", "Compartir");
  shareButton.addEventListener("click", onShare);
  reactWrap.append(reactButton);
  actions.append(reactWrap, commentButton, shareButton);
  area.append(summary, actions);

  let picker = null;
  let timer = null;
  let openedByPress = false;
  const reactions = () => getUniquePostReactions(postDiv._postData?.reactions);
  const mine = () => {
    const uid = getCurrentUser()?.uid;
    return Object.keys(reactions()).find((emoji) => reactions()[emoji].includes(uid)) || "";
  };

  function refresh() {
    const own = mine();
    reactButton.classList.toggle("is-active", Boolean(own));
    reactButton.setAttribute("aria-pressed", String(Boolean(own)));
    reactButton.firstElementChild.innerHTML = own ? "" : icono("corazon");
    if (own) reactButton.firstElementChild.textContent = own;
    reactButton.lastElementChild.textContent = REACTION_NAMES[own] || (own ? "Reaccionaste" : "Me encanta");
    summary.replaceChildren(...createReactionsSummary(postId, postDiv._postData), commentCount);
  }

  const closeOutside = (event) => {
    if (!reactWrap.contains(event.target)) closePicker();
  };
  function closePicker() {
    clearTimeout(timer);
    picker?.remove();
    picker = null;
    document.removeEventListener("pointerdown", closeOutside, true);
  }

  // La reacción se ve al instante y se deshace si no se pudo guardar.
  async function react(emoji) {
    closePicker();
    const user = getCurrentUser();
    if (!user) return alert("Inicia sesión para reaccionar.");
    const previous = postDiv._postData;
    const removing = emoji === mine();
    const next = {};
    Object.entries(reactions()).forEach(([key, ids]) => {
      const others = ids.filter((uid) => uid !== user.uid);
      if (others.length) next[key] = others;
    });
    if (!removing) next[emoji] = [...(next[emoji] || []), user.uid];
    postDiv._postData = { ...previous, reactions: next };
    refresh();
    if (!removing)
      reactButton.firstElementChild.animate(
        [{ transform: "scale(1)" }, { transform: "scale(1.5) rotate(-10deg)" }, { transform: "scale(1)" }],
        { duration: 380, easing: "ease-out" },
      );
    try {
      await updateDoc(doc(db, "posts", postId), { reactions: next });
    } catch (error) {
      postDiv._postData = previous;
      refresh();
      alert("Error al reaccionar: " + error.message);
    }
  }

  function openPicker() {
    if (picker) return;
    const own = mine();
    picker = document.createElement("div");
    picker.className = "reaction-popup pb-selector";
    picker.setAttribute("role", "group");
    picker.setAttribute("aria-label", "Elige una reacción");
    reactionEmojis.forEach((emoji) => {
      const option = document.createElement("button");
      option.type = "button";
      option.textContent = emoji;
      option.title = REACTION_NAMES[emoji];
      option.setAttribute("aria-label", REACTION_NAMES[emoji]);
      option.classList.toggle("is-mine", emoji === own);
      option.addEventListener("click", () => react(emoji));
      picker.append(option);
    });
    reactWrap.append(picker);
    document.addEventListener("pointerdown", closeOutside, true);
  }

  // Un toque reacciona; mantener presionado (o dejar el cursor encima) muestra todas las opciones.
  reactButton.addEventListener("pointerdown", (event) => {
    openedByPress = false;
    if (event.pointerType === "mouse") return;
    clearTimeout(timer);
    timer = setTimeout(() => {
      openedByPress = true;
      openPicker();
    }, 380);
  });
  ["pointerup", "pointercancel"].forEach((type) =>
    reactButton.addEventListener(type, (event) => event.pointerType !== "mouse" && clearTimeout(timer)),
  );
  reactButton.addEventListener("contextmenu", (event) => event.preventDefault());
  reactButton.addEventListener("click", () => {
    if (openedByPress) {
      openedByPress = false;
      return;
    }
    react(mine() || "❤️");
  });
  reactButton.addEventListener("keydown", (event) => {
    if (event.key !== "ArrowUp") return;
    event.preventDefault();
    openPicker();
    picker.firstElementChild.focus();
  });
  reactWrap.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || !picker) return;
    closePicker();
    reactButton.focus();
  });
  reactWrap.addEventListener("pointerenter", (event) => {
    if (event.pointerType !== "mouse") return;
    clearTimeout(timer);
    timer = setTimeout(openPicker, 420);
  });
  reactWrap.addEventListener("pointerleave", (event) => {
    if (event.pointerType !== "mouse") return;
    clearTimeout(timer);
    timer = setTimeout(closePicker, 320);
  });

  postDiv.refreshReactions = refresh;
  postDiv.showCommentCount = (count) => {
    commentCount.hidden = !count;
    commentCount.textContent = count === 1 ? "1 comentario" : `${count} comentarios`;
  };
  refresh();
  return area;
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

// Emojis recibidos (los más usados primero) y total; al pulsarlos se ve quién reaccionó.
function createReactionsSummary(postId, postData) {
  const reactions = getUniquePostReactions(postData?.reactions);
  const entries = Object.entries(reactions).sort((a, b) => b[1].length - a[1].length);
  const total = entries.reduce((sum, [, userIds]) => sum + userIds.length, 0);
  if (!total) return [];
  const button = document.createElement("button");
  button.type = "button";
  button.className = "pb-reacciones";
  button.setAttribute("aria-label", `Ver las ${total} reacciones y quién reaccionó`);
  const stack = document.createElement("span");
  stack.className = "pb-emojis";
  entries.slice(0, 3).forEach(([emoji]) => {
    const item = document.createElement("span");
    item.textContent = emoji;
    stack.append(item);
  });
  const count = document.createElement("span");
  count.textContent = String(total);
  button.append(stack, count);
  button.addEventListener("click", () => showReactionsView(reactions));
  return [button];
}

let reactionsViewGeneration = 0;
let reactionsViewReturnFocus = null;
function closeReactionsView() {
  reactionsViewGeneration++;
  elements.reactionsViewModal.classList.add("hidden");
  if (reactionsViewReturnFocus?.isConnected) reactionsViewReturnFocus.focus();
  reactionsViewReturnFocus = null;
}

// Presenta a las personas que reaccionaron, con pestañas por tipo de reacción.
async function showReactionsView(reactions) {
  const generation = ++reactionsViewGeneration;
  const groups = Object.entries(reactions).sort((a, b) => b[1].length - a[1].length);
  const entries = groups.flatMap(([emoji, userIds]) => userIds.map((uid) => ({ emoji, uid })));
  const tabs = document.getElementById("reactionsViewTabs");
  const list = elements.reactionsViewList;
  reactionsViewReturnFocus = document.activeElement;
  tabs.replaceChildren();
  list.replaceChildren();
  list.setAttribute("aria-busy", "true");
  elements.reactionsViewModal.classList.remove("hidden");
  elements.closeReactionsViewBtn.focus();

  const people = await Promise.all(
    entries.map(async (entry) => ({ ...entry, name: await getUserName(entry.uid) })),
  );
  if (generation !== reactionsViewGeneration) return;
  list.removeAttribute("aria-busy");

  const show = (selected) => {
    [...tabs.children].forEach((tab) =>
      tab.setAttribute("aria-pressed", String(tab.dataset.emoji === selected)),
    );
    list.replaceChildren(
      ...people
        .filter(({ emoji }) => !selected || emoji === selected)
        .map(({ emoji, uid, name }) => {
          const row = document.createElement("li");
          row.className = "reaction-person-row";
          const personName = document.createElement("span");
          personName.className = "reaction-person-name";
          personName.dataset.profileUserId = uid;
          personName.dataset.noTranslate = "";
          personName.textContent = name;
          const reaction = document.createElement("span");
          reaction.className = "reaction-person-emoji";
          reaction.setAttribute("aria-label", REACTION_NAMES[emoji] || emoji);
          reaction.textContent = emoji;
          row.append(crearAvatar(uid, name), personName, reaction);
          return row;
        }),
    );
  };
  [["", people.length], ...groups.map(([emoji, userIds]) => [emoji, userIds.length])].forEach(
    ([emoji, count]) => {
      const tab = document.createElement("button");
      tab.type = "button";
      tab.dataset.emoji = emoji;
      const label = document.createElement("span");
      label.textContent = emoji || "Todas";
      const number = document.createElement("b");
      number.textContent = String(count);
      tab.append(label, number);
      tab.addEventListener("click", () => show(emoji));
      tabs.append(tab);
    },
  );
  show("");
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
