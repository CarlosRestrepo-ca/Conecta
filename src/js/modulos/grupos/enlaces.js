// Enlaces de los chats: los vuelve pulsables, multicolor y con vista previa.
import { supabase } from "../../nucleo/supabase/index.js";

const LINK = /(?:https?:\/\/|www\.)[^\s<>"'`]+/gi;
const previews = new Map();

// Quita la puntuación final de la frase, sin romper paréntesis que forman parte del enlace.
function trimLink(raw) {
  let link = raw.replace(/[.,;:!?…]+$/, "");
  while (/[)\]]$/.test(link)) {
    const open = link.at(-1) === ")" ? "(" : "[";
    if (link.split(open).length >= link.split(link.at(-1)).length) break;
    link = link.slice(0, -1).replace(/[.,;:!?…]+$/, "");
  }
  return link;
}

function toUrl(link) {
  try {
    const url = new URL(/^www\./i.test(link) ? `https://${link}` : link);
    return ["http:", "https:"].includes(url.protocol) && url.hostname.includes(".") ? url.href : "";
  } catch {
    return "";
  }
}

// Direcciones de todos los enlaces de un texto, sin repetir.
export function findLinks(value) {
  const urls = [...String(value || "").matchAll(LINK)].map((match) => toUrl(trimLink(match[0])));
  return [...new Set(urls)].filter((url) => url && !url.includes("birthday-letter="));
}

function openIn(link, url) {
  link.href = url;
  link.target = "_blank";
  link.rel = "noopener noreferrer nofollow";
}

// Escribe el texto en el elemento y devuelve la dirección del primer enlace.
export function writeLinkedText(element, value) {
  const text = String(value || "");
  let last = 0;
  let first = "";
  for (const match of text.matchAll(LINK)) {
    const label = trimLink(match[0]);
    const url = toUrl(label);
    // Las cartas de cumpleaños tienen su propia tarjeta (cumpleanos/cartas.js).
    if (!url || url.includes("birthday-letter=")) continue;
    first ||= url;
    const link = document.createElement("a");
    link.className = "group-chat-link";
    link.dataset.noTranslate = "";
    link.textContent = label;
    openIn(link, url);
    element.append(text.slice(last, match.index), link);
    last = match.index + label.length;
  }
  element.append(text.slice(last));
  return first;
}

function loadPreview(url) {
  if (!previews.has(url)) {
    const request = supabase.functions
      .invoke("vista-previa", { body: { url } })
      .then(({ data, error }) => {
        if (error) throw error;
        return data?.title ? data : null;
      })
      .catch(() => {
        // Un fallo de conexión se puede reintentar más tarde.
        setTimeout(() => previews.delete(url), 60000);
        return null;
      });
    previews.set(url, request);
  }
  return previews.get(url);
}

// Añade la tarjeta cuando haya datos; si la página no los ofrece, queda solo el enlace.
export async function addLinkPreview(container, url, messages) {
  const data = await loadPreview(url);
  if (!data || !container.isConnected) return;
  // Si ya se estaba al final del chat, el último mensaje sigue a la vista.
  const keepScroll = (change) => {
    const atEnd = messages.scrollHeight - messages.scrollTop - messages.clientHeight < 80;
    change();
    if (atEnd) messages.scrollTop = messages.scrollHeight;
  };
  const card = document.createElement("a");
  card.className = "group-link-card";
  openIn(card, url);
  // La función entrega la imagen ya descargada: así el sitio enlazado no ve a quien abre el chat.
  if (data.image?.startsWith("data:image/")) {
    const image = document.createElement("img");
    image.alt = "";
    image.onerror = () => keepScroll(() => image.remove());
    image.src = data.image;
    card.append(image);
  }
  const info = document.createElement("span");
  info.className = "group-link-info";
  info.dataset.noTranslate = "";
  for (const [tag, value] of [
    ["small", data.site || new URL(url).hostname.replace(/^www\./, "")],
    ["strong", data.title],
    ["span", data.description],
  ]) {
    if (!value) continue;
    const line = document.createElement(tag);
    line.textContent = value;
    info.append(line);
  }
  card.append(info);
  keepScroll(() => container.append(card));
}
