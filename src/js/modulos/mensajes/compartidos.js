// Archivos, enlaces e imágenes que se han compartido en un chat normal. Lo eliminado no aparece.
import { openImageLightbox } from "../../interfaz/visor-imagenes.js";
import { fechaCorta } from "../../nucleo/fechas.js";
import { getCurrentUser } from "../../nucleo/estado.js";
import { collection, db, getDocs, orderBy, query } from "../../nucleo/supabase/index.js";
import { createFileCard } from "../grupos/adjuntos.js";
import { findLinks } from "../grupos/enlaces.js";
import { chatState } from "./estado-chat.js";
import { openChatPanel } from "./panel-chat.js";

const KINDS = [
  ["images", "Imágenes", "Aún no hay imágenes en este chat."],
  ["files", "Archivos", "Aún no hay archivos en este chat."],
  ["links", "Enlaces", "Aún no hay enlaces en este chat."],
];
let refresh = null;

function el(tag, className = "", text = "") {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

async function loadShared(chatId, uid) {
  const snap = await getDocs(
    query(collection(db, "chats", chatId, "messages"), orderBy("timestamp", "desc")),
  );
  const found = { images: [], files: [], links: [] };
  snap.docs.forEach((item) => {
    const msg = item.data();
    if (msg.hiddenFor?.includes(uid)) return;
    const base = { msg, date: msg.timestamp?.toDate?.() || null, mine: msg.sender === uid };
    if (msg.image) found.images.push(base);
    if (msg.filePath) found.files.push(base);
    findLinks(msg.message).forEach((url) => found.links.push({ ...base, url }));
  });
  return found;
}

const caption = (item, name) => {
  const line = el("small", "chat-compartido-dato", `${item.mine ? "Tú" : name} · ${fechaCorta(item.date)}`);
  line.dataset.noTranslate = "";
  return line;
};

const views = {
  images(items) {
    const grid = el("div", "chat-compartido-fotos");
    const urls = items.map((item) => item.msg.image);
    items.forEach((item, index) => {
      const button = el("button");
      button.type = "button";
      button.setAttribute("aria-label", `Ver imagen ${index + 1} de ${items.length}`);
      const image = el("img");
      image.src = item.msg.image;
      image.alt = "";
      image.loading = "lazy";
      image.onerror = () => button.classList.add("is-missing");
      button.append(image);
      button.addEventListener("click", () => openImageLightbox(urls, index));
      grid.append(button);
    });
    return grid;
  },
  files(items, name) {
    const list = el("div", "chat-compartido-lista");
    items.forEach((item) => {
      const row = el("div");
      row.append(createFileCard(item.msg), caption(item, name));
      list.append(row);
    });
    return list;
  },
  links(items, name) {
    const list = el("div", "chat-compartido-lista");
    items.forEach((item) => {
      const row = el("div");
      const link = el("a", "chat-compartido-enlace");
      link.href = item.url;
      link.target = "_blank";
      link.rel = "noopener noreferrer nofollow";
      link.dataset.noTranslate = "";
      link.append(
        el("strong", "", new URL(item.url).hostname.replace(/^www\./, "")),
        el("span", "group-chat-link", item.url),
      );
      row.append(link, caption(item, name));
      list.append(row);
    });
    return list;
  },
};

export function openSharedPanel(name) {
  const uid = getCurrentUser()?.uid;
  const friendId = chatState.chatWithUser;
  if (!uid || !friendId) return;
  const chatId = [uid, friendId].sort().join("_");
  let tab = "images";
  let shared = null;
  const body = openChatPanel("Archivos, enlaces e imágenes", "is-compartidos", () => {
    refresh = null;
  });
  const tabs = el("div", "chat-panel-pestanas");
  const content = el("div", "chat-panel-contenido");
  content.setAttribute("aria-live", "polite");
  content.append(el("p", "chat-panel-vacio", "Cargando…"));
  body.append(tabs, content);

  const show = () => {
    tabs.replaceChildren(
      ...KINDS.map(([kind, label]) => {
        const button = el("button", kind === tab ? "is-active" : "", `${label} (${shared[kind].length})`);
        button.type = "button";
        button.setAttribute("aria-pressed", String(kind === tab));
        button.addEventListener("click", () => {
          tab = kind;
          show();
          content.scrollTop = 0;
        });
        return button;
      }),
    );
    const empty = KINDS.find(([kind]) => kind === tab)[2];
    content.replaceChildren(
      shared[tab].length ? views[tab](shared[tab], name) : el("p", "chat-panel-vacio", empty),
    );
  };
  const load = async () => {
    try {
      const next = await loadShared(chatId, uid);
      if (!body.isConnected) return;
      const first = !shared;
      shared = next;
      // Se empieza por lo primero que tenga algo.
      if (first) tab = KINDS.find(([kind]) => shared[kind].length)?.[0] || "images";
      show();
    } catch (error) {
      if (body.isConnected && !shared)
        content.replaceChildren(el("p", "chat-panel-vacio", `No se pudo cargar: ${error.message}`));
    }
  };
  refresh = load;
  load();
}

// Con el panel abierto, lo que se envía o se elimina se refleja en él.
export const refreshSharedPanel = () => refresh?.();
