// Cartas de felicitación y su enlace para compartir.
import { elements } from "../../nucleo/elementos.js";
import { appState, getCurrentUser } from "../../nucleo/estado.js";
import { addDoc, collection, db, doc, getDoc, serverTimestamp } from "../../nucleo/supabase/index.js";

// Cumpleaños de amigos y cartas compartidas.
const birthdayState = { people: [], selected: null, letterId: null, readOnly: false };
const birthdayEls = {
  widgetText: document.getElementById("birthdayWidgetText"),
  open: document.getElementById("openBirthdayBtn"),
  modal: document.getElementById("birthdayModal"),
  close: document.getElementById("closeBirthdayBtn"),
  gender: document.getElementById("birthdayGender"),
  message: document.getElementById("birthdayMessage"),
  to: document.getElementById("birthdayLetterTo"),
  from: document.getElementById("birthdayLetterFrom"),
  send: document.getElementById("sendBirthdayBtn"),
  note: document.getElementById("birthdayReadOnlyNote"),
  shell: document.querySelector(".birthday-letter-shell"),
};
function birthdayName(person) {
  return person.profile?.name?.trim() || person.username || "Tu amigo";
}

function openBirthdayEditor(person, options = {}) {
  if (!person || !birthdayEls.modal) return;
  birthdayState.selected = person;
  birthdayState.letterId = options.letterId || null;
  birthdayState.readOnly = Boolean(options.readOnly);
  birthdayEls.to.textContent = `Para ${birthdayName(person)}`;
  birthdayEls.from.textContent = options.senderName
    ? `De ${options.senderName}`
    : `De ${appState.profile?.profile?.name || appState.profile?.username || "tu amigo"}`;
  birthdayEls.message.value =
    options.message ||
    "Que este nuevo año de vida llegue lleno de alegría, sueños cumplidos y momentos inolvidables. ¡Feliz cumpleaños! 🎉";
  birthdayEls.gender.value = options.gender || "woman";
  birthdayEls.message.readOnly = birthdayState.readOnly;
  birthdayEls.gender.disabled = birthdayState.readOnly;
  birthdayEls.send.classList.toggle("hidden", birthdayState.readOnly);
  birthdayEls.note.classList.toggle("hidden", !birthdayState.readOnly);
  birthdayEls.shell.dataset.gender = birthdayEls.gender.value;
  birthdayEls.modal.classList.remove("hidden");
}

function closeBirthdayModal() {
  birthdayEls.modal?.classList.add("hidden");
}

async function openBirthdayLetterFromHash() {
  const match = window.location.hash.match(/^#birthday-letter=(.+)$/);
  if (!match || !birthdayEls.modal) return;
  try {
    const snap = await getDoc(doc(db, "birthdayLetters", decodeURIComponent(match[1])));
    if (!snap.exists()) return;
    const data = snap.data();
    openBirthdayEditor(
      { id: data.recipientId, username: data.recipientName, profile: { name: data.recipientName } },
      {
        readOnly: true,
        letterId: snap.id,
        senderName: data.senderName,
        message: data.message,
        gender: data.gender,
      },
    );
  } catch (error) {
    console.error("No se pudo abrir la carta:", error);
  }
}

// Convierte los enlaces de cartas en enlaces accesibles dentro de las burbujas del chat.
function linkifyBirthdayMessages() {
  const root = elements.chatMessages;
  if (!root) return;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const textNodes = [];
  let node;
  while ((node = walker.nextNode())) {
    if (node.parentElement?.closest("a, script, style")) continue;
    if (/https?:\/\/[^\s]+birthday-letter=[^\s]+/.test(node.nodeValue || "")) textNodes.push(node);
  }
  textNodes.forEach((textNode) => {
    const fragment = document.createDocumentFragment();
    const value = textNode.nodeValue;
    const expression = /(https?:\/\/[^\s]+birthday-letter=[^\s]+)/g;
    let lastIndex = 0;
    value.replace(expression, (url, _match, offset) => {
      fragment.appendChild(document.createTextNode(value.slice(lastIndex, offset)));
      const link = document.createElement("a");
      link.href = url.replace(/[.,!?]+$/, "");
      link.textContent = "Abrir carta de cumpleaños";
      link.target = "_self";
      link.rel = "noopener";
      link.className = "birthday-chat-link";
      fragment.appendChild(link);
      lastIndex = offset + url.length;
      return url;
    });
    fragment.appendChild(document.createTextNode(value.slice(lastIndex)));
    textNode.replaceWith(fragment);
  });
}

const birthdayChatObserver = elements.chatMessages && new MutationObserver(linkifyBirthdayMessages);

export function iniciarCartas() {
  birthdayEls.gender?.addEventListener("change", () => {
    birthdayEls.shell.dataset.gender = birthdayEls.gender.value;
  });
  birthdayEls.open?.addEventListener("click", () => openBirthdayEditor(birthdayState.selected));
  birthdayEls.close?.addEventListener("click", closeBirthdayModal);
  birthdayEls.modal?.addEventListener("click", (event) => {
    if (event.target.dataset.closeBirthday) closeBirthdayModal();
  });
  birthdayEls.send?.addEventListener("click", async () => {
    const recipient = birthdayState.selected;
    const sessionUser = getCurrentUser();
    if (!sessionUser || !recipient) return;
    birthdayEls.send.disabled = true;
    birthdayEls.send.textContent = "Enviando…";
    try {
      const senderSnap = await getDoc(doc(db, "users", sessionUser.uid));
      const sender = senderSnap.exists() ? senderSnap.data() : {};
      const senderName = sender.profile?.name?.trim() || sender.username || "Un amigo";
      const letter = await addDoc(collection(db, "birthdayLetters"), {
        senderId: sessionUser.uid,
        recipientId: recipient.id,
        senderName,
        recipientName: birthdayName(recipient),
        message: birthdayEls.message.value.trim() || "¡Feliz cumpleaños! 🎉",
        gender: birthdayEls.gender.value,
        createdAt: serverTimestamp(),
      });
      const url = new URL(window.location.href);
      url.hash = `birthday-letter=${letter.id}`;
      const chatId = [sessionUser.uid, recipient.id].sort().join("_");
      await addDoc(collection(db, "chats", chatId, "messages"), {
        sender: sessionUser.uid,
        receiver: recipient.id,
        message: `${senderName} quiere felicitarte!\n${url.toString()}`,
        image: null,
        timestamp: serverTimestamp(),
        read: false,
        readTimestamp: null,
      });
      closeBirthdayModal();
      alert("La felicitación fue enviada al chat.");
    } catch (error) {
      alert("No se pudo enviar la felicitación: " + error.message);
    } finally {
      birthdayEls.send.disabled = false;
      birthdayEls.send.textContent = "Enviar felicitación";
    }
  });
  window.addEventListener("hashchange", openBirthdayLetterFromHash);
  // La carga se inicia al activar Inicio, cuando la sesión ya está disponible.
  setTimeout(openBirthdayLetterFromHash, 350);
  birthdayChatObserver?.observe(elements.chatMessages, { childList: true, subtree: true });
  linkifyBirthdayMessages();
}
