// Botón flotante con las personas en línea.
import { isOnline } from "../../nucleo/presencia.js";
import {
  auth,
  collection,
  db,
  onAuthStateChanged,
  limit,
  onSnapshot,
  orderBy,
  query,
  refreshEvery,
  where,
} from "../../nucleo/supabase/index.js";

// Con muchas personas conectadas se muestran las de actividad más reciente.
const MAX_PEOPLE = 60;
const DEFAULT_AVATAR = "./img/acceso.webp";
const messagesSection = document.getElementById("messagesSection");
const chatWindow = document.getElementById("chatWindow");
let me = null;
let unsubscribe = null;
let candidates = [];
let people = [];
let panelOpen = false;
let syncFrame = 0;
function el(tag, className = "", text = "") {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

// ---------- Construcción del botón y del panel ----------
const fab = el("button", "online-fab hidden");
const fabDot = el("span", "online-fab-dot");
const fabCount = el("span", "online-fab-count", "0");
const panel = el("section", "online-panel hidden");
const card = el("div", "online-panel-card");
const head = el("header", "online-panel-head");
const headText = el("div");
const headTitle = el("strong", "", "Personas en línea");
const headSub = el("small", "", "Activas ahora");
const closeBtn = el("button", "online-panel-close", "×");
const list = el("ul", "online-panel-list");
// ---------- Visibilidad ----------
// Solo se muestra en la lista general de chats: no en Grupos, en CIPAS ni dentro de un chat.
function isElsewhere() {
  const cipaChat = document.getElementById("cipaChatView");
  return Boolean(
    messagesSection?.classList.contains("messages-chat-open") ||
    messagesSection?.classList.contains("group-chat-open") ||
    messagesSection?.classList.contains("messages-groups-open") ||
    document.body.classList.contains("cipas-window-open") ||
    (chatWindow && !chatWindow.hidden) ||
    (cipaChat && !cipaChat.hidden),
  );
}

function shouldShow() {
  return Boolean(me && messagesSection && !messagesSection.classList.contains("hidden") && !isElsewhere());
}

function sync() {
  const show = shouldShow();
  fab.classList.toggle("hidden", !show);
  if (!show) closePanel();
  // Solo se consulta quién está en línea mientras se ve la lista de chats.
  if (show && !unsubscribe) subscribePeople();
  if (!show) stopPeople();
}

function scheduleSync() {
  if (syncFrame) return;
  syncFrame = requestAnimationFrame(() => {
    syncFrame = 0;
    sync();
  });
}

// Solo se observan los nodos que cambian al navegar o al abrir un chat.
const observer = new MutationObserver(scheduleSync);
// ---------- Panel ----------
function openPanel() {
  panelOpen = true;
  panel.classList.remove("hidden");
  requestAnimationFrame(() => panel.classList.add("is-open"));
  fab.setAttribute("aria-expanded", "true");
  closeBtn.focus();
}

function closePanel() {
  if (!panelOpen) return;
  panelOpen = false;
  panel.classList.remove("is-open");
  fab.setAttribute("aria-expanded", "false");
  setTimeout(() => {
    if (!panelOpen) panel.classList.add("hidden");
  }, 240);
}

// ---------- Datos ----------
function nameOf(data) {
  return data.profile?.name?.trim() || data.username || "Usuario";
}

function renderPeople() {
  const count = people.length >= MAX_PEOPLE - 1 ? `${people.length}+` : people.length;
  fabCount.textContent = String(count);
  fab.classList.toggle("is-empty", count === 0);
  fab.setAttribute("aria-label", `Personas en línea: ${count}`);
  fab.title = `Personas en línea: ${count}`;

  list.replaceChildren();
  if (!count) {
    list.append(el("li", "online-empty", "No hay personas en línea."));
    return;
  }
  people.forEach(({ uid, data }) => {
    const name = nameOf(data);
    const item = el("li");
    const button = el("button", "online-person");
    button.type = "button";
    button.setAttribute("aria-label", `Abrir chat con ${name}`);

    const avatar = el("span", "online-person-avatar");
    const img = el("img");
    img.alt = "";
    img.loading = "lazy";
    img.onerror = () => {
      img.onerror = null;
      img.src = DEFAULT_AVATAR;
    };
    img.src = data.profile?.photo || DEFAULT_AVATAR;
    avatar.append(img);

    const info = el("span", "online-person-info");
    const nameLine = el("span", "online-person-name");
    nameLine.append(document.createTextNode(name));
    if (data.tutorVerified === true) {
      const badge = el("span", "online-verified", "✓");
      badge.title = "Tutor verificado";
      badge.setAttribute("aria-label", "Tutor verificado");
      nameLine.append(badge);
    }
    const sub = el("small", "online-person-sub", "En línea");
    info.append(nameLine, sub);

    button.append(avatar, info);
    button.addEventListener("click", () => {
      closePanel();
      window.ConectaOpenChat?.(name, uid);
    });
    item.append(button);
    list.append(item);
  });
}

// Vuelve a calcular quién sigue activo; solo repinta si cambió la lista.
let shownKey = "";
function refreshPeople() {
  people = candidates
    .filter((person) => isOnline(person.data))
    .sort((a, b) => nameOf(a.data).localeCompare(nameOf(b.data), "es"));
  const key = JSON.stringify(
    people.map(({ uid, data }) => [uid, nameOf(data), data.profile?.photo, data.tutorVerified]),
  );
  if (key === shownKey) return;
  shownKey = key;
  renderPeople();
}

function stopPeople() {
  unsubscribe?.();
  unsubscribe = null;
}

function subscribePeople() {
  const uid = me.uid;
  unsubscribe = onSnapshot(
    query(
      collection(db, "users"),
      where("online", "==", true),
      orderBy("lastActive", "desc"),
      limit(MAX_PEOPLE),
      refreshEvery(60000),
    ),
    (snapshot) => {
      if (!me || me.uid !== uid) return;
      candidates = snapshot.docs
        .filter((item) => item.id !== uid)
        .map((item) => ({ uid: item.id, data: item.data() }));
      refreshPeople();
    },
    (error) => console.warn("No se pudieron cargar las personas en línea:", error),
  );
}

export function iniciarPersonasEnLinea() {
  fab.id = "onlineFab";
  fab.type = "button";
  fab.setAttribute("aria-expanded", "false");
  fab.innerHTML =
    '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.6-3.4 3.3-5.5 6.5-5.5s5.9 2.1 6.5 5.5"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18.5 14.6c1.6.9 2.6 2.7 3 5.4"/></svg>';
  fabDot.setAttribute("aria-hidden", "true");
  fab.append(fabDot, fabCount);
  panel.id = "onlinePanel";
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-label", "Personas en línea");
  headText.append(headTitle, headSub);
  closeBtn.type = "button";
  closeBtn.setAttribute("aria-label", "Cerrar");
  head.append(headText, closeBtn);
  list.setAttribute("aria-live", "polite");
  card.append(head, list);
  panel.append(card);
  document.body.append(fab, panel);
  [document.body, messagesSection, chatWindow, document.getElementById("cipaChatView")]
    .filter(Boolean)
    .forEach((node) => observer.observe(node, { attributes: true, attributeFilter: ["class", "hidden"] }));
  fab.addEventListener("click", () => (panelOpen ? closePanel() : openPanel()));
  closeBtn.addEventListener("click", closePanel);
  panel.addEventListener("click", (event) => {
    if (event.target === panel) closePanel();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && panelOpen) closePanel();
  });
  onAuthStateChanged(auth, (user) => {
    me = user ? { uid: user.uid } : null;
    stopPeople();
    candidates = [];
    refreshPeople();
    closePanel();
    sync();
  });
  renderPeople();
  sync();
  setInterval(refreshPeople, 60000);
}
