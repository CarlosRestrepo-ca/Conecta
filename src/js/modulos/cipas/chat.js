// Chat de cada grupo de CIPAS.
import { $ } from "../../nucleo/dom.js";
import {
  addDoc,
  collection,
  db,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
} from "../../nucleo/supabase/index.js";
import { startRecording, stopRecording } from "./chat-audio.js";
import { handlePhotoPicked, renderPreview } from "./chat-fotos.js";
import { el, scrollChatToEnd, setChatNotice, setStatus } from "./comun.js";
import { createOlderButton } from "../comunidad/comun.js";
import { createVoicePlayer } from "../mensajes/burbuja.js";
import { cipasState, MAX_MESSAGE_LENGTH, ui } from "./estado.js";

// ---------- Chat de la CIPAS (solo integrantes) ----------
// La estructura del chat se construye aquí para mantener una cabecera compacta, burbujas y barra de envío.
export function buildChatShell() {
  const view = $("cipaChatView");
  if (!view) return;
  view.replaceChildren();
  view.className = "cipaui-chat-view";

  const header = el("header", "cipaui-chat-header");
  const back = el("button", "cipaui-chat-back", "‹");
  back.id = "cipaChatBack";
  back.type = "button";
  back.setAttribute("aria-label", "Volver");
  const avatar = el("span", "cipaui-chat-avatar", "🤝");
  avatar.setAttribute("aria-hidden", "true");
  const info = el("button", "cipaui-chat-info");
  info.type = "button";
  info.title = "Ver integrantes";
  ui.title = el("strong", "cipaui-chat-title");
  ui.title.id = "cipaChatTitle";
  ui.sub = el("small", "cipaui-chat-sub");
  ui.sub.id = "cipaChatSub";
  info.append(ui.title, ui.sub);
  ui.membersBtn = el("button", "cipaui-chat-members-btn");
  ui.membersBtn.type = "button";
  ui.membersBtn.title = "Ver integrantes";
  ui.membersBtn.setAttribute("aria-label", "Ver integrantes");
  ui.membersBtn.setAttribute("aria-expanded", "false");
  ui.membersBtn.innerHTML =
    '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="currentColor" d="M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm0 2c-3.3 0-7 1.7-7 4.5V20h14v-2.500C16 14.700 12.300 13 9 13zm7.500-2a3.500 3.500 0 1 0-1.700-6.600 5.900 5.900 0 0 1 0 6.200c.5.300 1.100.4 1.700.4zm1 2.200c1.300 1 2 2.400 2 4.300V20H22v-2.500c0-2.300-2.200-3.800-4.500-4.300z"/></svg>';
  ui.members = el("div", "cipaui-chat-members");
  ui.members.hidden = true;
  info.addEventListener("click", toggleMembers);
  ui.membersBtn.addEventListener("click", toggleMembers);
  header.append(back, avatar, info, ui.membersBtn);

  ui.messages = el("div", "cipaui-chat-messages");
  ui.messages.id = "cipaChatMessages";
  ui.messages.setAttribute("aria-live", "polite");

  ui.notice = el("p", "cipaui-chat-notice");
  ui.notice.setAttribute("role", "status");
  ui.notice.hidden = true;

  ui.preview = el("div", "cipaui-chat-preview");
  ui.preview.hidden = true;

  ui.recording = el("div", "cipaui-chat-recording");
  ui.recording.hidden = true;
  const dot = el("span", "cipaui-chat-rec-dot");
  dot.setAttribute("aria-hidden", "true");
  ui.recText = el("span", "cipaui-chat-rec-text", "Grabando…");
  ui.recCancel = el("button", "cipaui-chat-rec-cancel", "Cancelar");
  ui.recCancel.type = "button";
  ui.recCancel.onclick = () => stopRecording(false);
  ui.recording.append(dot, ui.recText, ui.recCancel);

  const form = el("form", "cipaui-chat-composer");
  form.id = "cipaChatForm";
  form.autocomplete = "off";

  ui.photoInput = el("input", "cipaui-chat-file");
  ui.photoInput.type = "file";
  ui.photoInput.accept = "image/*";
  ui.photoInput.hidden = true;
  ui.photoInput.id = "cipaPhotoInput";

  ui.photoBtn = el("button", "cipaui-chat-icon-btn");
  ui.photoBtn.type = "button";
  ui.photoBtn.setAttribute("aria-label", "Adjuntar foto");
  ui.photoBtn.title = "Adjuntar foto";
  ui.photoBtn.innerHTML =
    '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M9 3 7.2 5H4a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-3.2L15 3H9zm3 5a5 5 0 1 1 0 10 5 5 0 0 1 0-10zm0 2a3 3 0 1 0 0 6 3 3 0 0 0 0-6z"/></svg>';

  ui.input = el("input", "cipaui-chat-input");
  ui.input.id = "cipaChatInput";
  ui.input.type = "text";
  ui.input.maxLength = MAX_MESSAGE_LENGTH;
  ui.input.autocomplete = "off";
  ui.input.enterKeyHint = "send";
  ui.input.placeholder = "Escribe un mensaje…";
  ui.input.setAttribute("aria-label", "Escribe un mensaje");

  ui.micBtn = el("button", "cipaui-chat-icon-btn");
  ui.micBtn.type = "button";
  ui.micBtn.setAttribute("aria-label", "Grabar nota de voz");
  ui.micBtn.title = "Grabar nota de voz";
  ui.micBtn.innerHTML =
    '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M12 15a3 3 0 0 0 3-3V6a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.92V21h2v-2.08A7 7 0 0 0 19 12h-2z"/></svg>';

  ui.sendBtn = el("button", "cipaui-chat-send");
  ui.sendBtn.type = "submit";
  ui.sendBtn.setAttribute("aria-label", "Enviar");
  ui.sendBtn.title = "Enviar";
  ui.sendBtn.innerHTML =
    '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M3.4 20.4 21 12 3.4 3.6 3.3 10l12.5 2-12.5 2z"/></svg>';

  form.append(ui.photoBtn, ui.micBtn, ui.input, ui.sendBtn);
  view.append(header, ui.members, ui.messages, ui.notice, ui.preview, ui.recording, ui.photoInput, form);

  back.addEventListener("click", leaveChat);
  ui.photoBtn.addEventListener("click", () => ui.photoInput.click());
  ui.photoInput.addEventListener("change", () => {
    const file = ui.photoInput.files?.[0];
    ui.photoInput.value = "";
    handlePhotoPicked(file);
  });
  ui.micBtn.addEventListener("click", () => (cipasState.recorder ? stopRecording(true) : startRecording()));
  form.addEventListener("submit", onChatSubmit);
}

// Vuelve al lugar desde el que se abrió: Mensajes o la lista de CIPAS.
function leaveChat() {
  const fromMessages = cipasState.openedFromMessages;
  closeChat();
  if (fromMessages) document.querySelector("#cipasWindow .cipas-window-back")?.click();
}

function toggleMembers() {
  const show = ui.members.hidden;
  ui.members.hidden = !show;
  ui.membersBtn.setAttribute("aria-expanded", String(show));
}

function renderMembers(cipaItem) {
  const list = el("ul", "cipaui-chat-members-list");
  (cipaItem.memberIds || []).forEach((uid) => {
    const name = cipaItem.memberNames?.[uid] || "Estudiante";
    const item = el("li");
    const initial = el("span", "cipaui-chat-member-initial", name.trim().charAt(0).toUpperCase());
    initial.setAttribute("aria-hidden", "true");
    item.append(initial, el("span", "cipaui-chat-member-name", name));
    if (uid === cipasState.me?.uid) item.append(el("small", "", "Tú"));
    else if (uid === cipaItem.createdBy) item.append(el("small", "", "Creó el grupo"));
    list.append(item);
  });
  ui.members.replaceChildren(el("strong", "", "Integrantes"), list);
  ui.members.hidden = true;
  ui.membersBtn.setAttribute("aria-expanded", "false");
}

function setChatWindowMode(on) {
  document.getElementById("cipasWindow")?.classList.toggle("is-chat-open", on);
}

export function setChatBusy(busy) {
  if (ui.sendBtn) ui.sendBtn.disabled = busy;
  if (ui.photoBtn) ui.photoBtn.disabled = busy;
}

// Se piden los mensajes más recientes; el botón de arriba amplía el historial.
const CIPA_PAGE_SIZE = 200;
let messageLimit = CIPA_PAGE_SIZE;
let heightBeforeOlder = 0;
function listenMessages() {
  cipasState.chatUnsubscribe?.();
  cipasState.chatUnsubscribe = onSnapshot(
    query(
      collection(db, "campusGroups", cipasState.chatId, "messages"),
      orderBy("createdAt", "desc"),
      limit(messageLimit),
    ),
    renderMessages,
    (error) => setChatNotice(`No se pudo cargar el chat: ${error.message}`, true),
  );
}

function renderMessages(snapshot) {
  const box = ui.messages;
  if (!box) return;
  box.replaceChildren();
  if (snapshot.empty) {
    box.append(el("p", "cipaui-chat-empty", "Aún no hay mensajes en esta CIPAS. ¡Escribe el primero!"));
    return;
  }
  if (snapshot.size >= messageLimit) {
    box.append(
      createOlderButton(() => {
        heightBeforeOlder = box.scrollHeight;
        messageLimit += CIPA_PAGE_SIZE;
        listenMessages();
      }),
    );
  }
  let lastDay = "";
  let lastSender = "";
  [...snapshot.docs].reverse().forEach((item) => {
    const message = item.data();
    const date = message.createdAt?.toDate?.() ?? null;
    const day = date ? date.toLocaleDateString("es", { day: "numeric", month: "long" }) : "";
    if (day && day !== lastDay) {
      box.append(el("div", "cipaui-chat-day", day));
      lastDay = day;
      lastSender = "";
    }
    // Los mensajes seguidos de una misma persona se agrupan y muestran su nombre una sola vez.
    box.append(renderBubble(message, date, message.uid === lastSender));
    lastSender = message.uid;
  });
  if (heightBeforeOlder) {
    box.scrollTop = box.scrollHeight - heightBeforeOlder;
    heightBeforeOlder = 0;
  } else scrollChatToEnd();
}

function renderBubble(message, date, grouped) {
  const mine = message.uid === cipasState.me?.uid;
  const row = el("div", `cipaui-chat-row ${mine ? "is-mine" : "is-other"}${grouped ? " is-grouped" : ""}`);
  const bubble = el("div", "cipaui-bubble");
  if (!mine && !grouped)
    bubble.append(el("span", "cipaui-bubble-author", message.senderName || "Estudiante"));
  if (message.image) bubble.append(renderImage(message.image));
  if (message.audio) bubble.append(createVoicePlayer(message.audio, message.audioSeconds));
  if (message.text) bubble.append(el("p", "cipaui-bubble-text", message.text));
  const time = el(
    "time",
    "cipaui-bubble-time",
    date ? date.toLocaleTimeString("es", { hour: "2-digit", minute: "2-digit" }) : "…",
  );
  if (date) time.dateTime = date.toISOString();
  bubble.append(time);
  row.append(bubble);
  return row;
}

function renderImage(src) {
  const btn = el("button", "cipaui-bubble-media");
  btn.type = "button";
  btn.setAttribute("aria-label", "Ver foto en grande");
  const img = el("img");
  img.src = src;
  img.alt = "Foto enviada en el chat";
  img.loading = "lazy";
  img.onload = scrollChatToEnd;
  btn.append(img);
  btn.onclick = () => openLightbox(src);
  return btn;
}

function openLightbox(src) {
  const overlay = el("div", "cipaui-lightbox");
  overlay.setAttribute("role", "dialog");
  overlay.setAttribute("aria-label", "Foto en grande");
  const img = el("img");
  img.src = src;
  img.alt = "Foto en grande";
  const close = el("button", "cipaui-lightbox-close", "✕");
  close.type = "button";
  close.setAttribute("aria-label", "Cerrar");
  const done = () => {
    overlay.remove();
    document.removeEventListener("keydown", onKey);
  };
  const onKey = (event) => {
    if (event.key === "Escape") done();
  };
  overlay.addEventListener("click", (event) => {
    if (event.target === overlay || event.target === close) done();
  });
  document.addEventListener("keydown", onKey);
  overlay.append(close, img);
  document.body.append(overlay);
  close.focus();
}

// ---------- Envío ----------
export async function sendToChat(currentChatId, payload) {
  if (!currentChatId || !cipasState.me) throw new Error("El chat no está disponible.");
  await addDoc(collection(db, "campusGroups", currentChatId, "messages"), {
    uid: cipasState.me.uid,
    senderName: cipasState.profile?.name || "Estudiante",
    type: payload.type,
    text: payload.text || "",
    image: payload.image || "",
    audio: payload.audio || "",
    audioSeconds: payload.audioSeconds || 0,
    createdAt: serverTimestamp(),
  });
}

async function onChatSubmit(event) {
  event.preventDefault();
  if (!cipasState.chatId || !cipasState.me) return;
  // Mientras se graba, "Enviar" termina la nota de voz y la manda.
  if (cipasState.recorder) return stopRecording(true);
  const text = ui.input.value.trim();
  if (!text && !cipasState.pendingImage) return;
  if (text.length > MAX_MESSAGE_LENGTH)
    return setChatNotice(`El mensaje puede tener máximo ${MAX_MESSAGE_LENGTH} caracteres.`, true);
  setChatBusy(true);
  try {
    if (cipasState.pendingImage) {
      await sendToChat(cipasState.chatId, { type: "image", image: cipasState.pendingImage.dataUrl, text });
      cipasState.pendingImage = null;
      renderPreview();
    } else {
      await sendToChat(cipasState.chatId, { type: "text", text });
    }
    ui.input.value = "";
    setChatNotice("");
  } catch (error) {
    setChatNotice(`No se pudo enviar el mensaje: ${error.message}`, true);
  } finally {
    setChatBusy(false);
    ui.input.focus();
  }
}

export async function openChat(cipaId, { fromMessages = false } = {}) {
  if (!cipasState.me) return setStatus("Inicia sesión para abrir el chat.", true);
  try {
    // Se vuelve a comprobar la membresía con datos frescos antes de mostrar mensajes.
    const snap = await getDoc(doc(db, "cipas", cipaId));
    if (!snap.exists()) return setStatus("La CIPAS ya no existe.", true);
    const data = snap.data();
    if (!(data.memberIds || []).includes(cipasState.me.uid)) {
      return setStatus("Solo los integrantes pueden ver el chat de esta CIPAS.", true);
    }
    if (!data.chatId) return setStatus("Esta CIPAS aún no tiene chat.", true);

    closeChat();
    cipasState.openedFromMessages = fromMessages;
    cipasState.chatCipaId = cipaId;
    renderMembers(data);
    cipasState.chatId = data.chatId;
    ui.title.textContent = data.name || "CIPAS";
    const count = (data.memberIds || []).length;
    ui.sub.textContent = `${count} integrante${count === 1 ? "" : "s"} · ${data.career || cipasState.profile?.career || "Carrera"}`;
    $("cipasListView").hidden = true;
    $("cipaChatView").hidden = false;
    setChatWindowMode(true);
    messageLimit = CIPA_PAGE_SIZE;
    listenMessages();
    setStatus("");
  } catch (error) {
    setStatus(`No se pudo abrir el chat: ${error.message}`, true);
  }
}

export function closeChat() {
  cipasState.chatUnsubscribe?.();
  cipasState.chatUnsubscribe = null;
  stopRecording(false);
  cipasState.pendingImage = null;
  cipasState.chatCipaId = null;
  cipasState.chatId = null;
  cipasState.openedFromMessages = false;
  const chatView = $("cipaChatView");
  if (chatView) chatView.hidden = true;
  const listView = $("cipasListView");
  if (listView) listView.hidden = false;
  setChatWindowMode(false);
  if (ui.messages) ui.messages.replaceChildren();
  if (ui.input) ui.input.value = "";
  setChatNotice("");
  renderPreview();
}
