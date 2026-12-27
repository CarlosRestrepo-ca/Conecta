// Cartas de felicitación: elegir diseño, escribir, enviar y abrir la carta recibida.
import { elements } from "../../nucleo/elementos.js";
import { getCurrentUser } from "../../nucleo/estado.js";
import { addDoc, collection, db, doc, getDoc, serverTimestamp } from "../../nucleo/supabase/index.js";
import { ilustracion } from "./ilustraciones.js";

const MENSAJE_INICIAL =
  "Que este nuevo año de vida llegue lleno de alegría, sueños cumplidos y momentos inolvidables. 🎉";
const $ = (id) => document.getElementById(id);
const els = {
  modal: $("birthdayModal"),
  close: $("closeBirthdayBtn"),
  designs: $("birthdayDesigns"),
  envelope: $("birthdayEnvelope"),
  envelopeTo: $("birthdayEnvelopeTo"),
  frame: $("birthdayCardFrame"),
  scene: $("birthdayScene"),
  to: $("birthdayLetterTo"),
  text: $("birthdayLetterText"),
  from: $("birthdayLetterFrom"),
  compose: $("birthdayCompose"),
  message: $("birthdayMessage"),
  send: $("sendBirthdayBtn"),
  shell: document.querySelector(".birthday-letter-shell"),
  card: document.querySelector(".bc-carta"),
};
const designButtons = [...document.querySelectorAll("[data-birthday-design]")];
let recipient = null;
let returnFocus = null;

const nameOf = (data) => data?.profile?.name?.trim() || data?.username || "Usuario";
const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function setDesign(design) {
  els.shell.dataset.gender = design;
  designButtons.forEach((button) =>
    button.setAttribute("aria-checked", String(button.dataset.birthdayDesign === design)),
  );
  els.scene.innerHTML = design ? ilustracion(design, "carta") : "";
}

function openModal() {
  returnFocus = document.activeElement;
  els.envelope.classList.remove("abriendo");
  els.card.classList.remove("sale");
  els.shell.querySelector(".bc-confeti")?.remove();
  els.modal.classList.remove("hidden");
  els.modal.scrollTop = 0;
}

function closeModal() {
  els.modal.classList.add("hidden");
  // Sin limpiar la dirección, volver a tocar la misma carta no la abriría.
  if (location.hash.startsWith("#birthday-letter="))
    history.replaceState(null, "", location.pathname + location.search);
  returnFocus?.focus?.();
}

// Prepara una carta nueva para la persona indicada.
export async function abrirFelicitacion(uid) {
  const user = getCurrentUser();
  if (!els.modal || !user || !uid || uid === user.uid) return;
  try {
    const [personSnap, ownSnap] = await Promise.all([
      getDoc(doc(db, "users", uid)),
      getDoc(doc(db, "users", user.uid)),
    ]);
    if (!personSnap.exists()) return alert("Usuario no encontrado.");
    const own = ownSnap.data() || {};
    recipient = {
      uid,
      name: nameOf(personSnap.data()),
      senderName: nameOf(own),
      isFriend: (own.friends || []).includes(uid),
    };
  } catch (error) {
    alert("No se pudo abrir la felicitación: " + error.message);
    return;
  }
  setDesign("");
  els.to.textContent = recipient.name;
  els.from.textContent = `De ${recipient.senderName}`;
  els.message.value = MENSAJE_INICIAL;
  els.text.textContent = MENSAJE_INICIAL;
  els.designs.hidden = false;
  els.envelope.hidden = true;
  els.frame.hidden = true;
  els.compose.hidden = true;
  openModal();
  designButtons[0].focus();
}

// Muestra una carta recibida o enviada dentro de su sobre.
async function openLetterFromHash() {
  const match = window.location.hash.match(/^#birthday-letter=(.+)$/);
  if (!match || !els.modal) return;
  try {
    const snap = await getDoc(doc(db, "birthdayLetters", decodeURIComponent(match[1])));
    if (!snap.exists()) return;
    const data = snap.data();
    recipient = null;
    setDesign(data.gender === "man" ? "man" : "woman");
    els.to.textContent = data.recipientName;
    els.envelopeTo.textContent = `Para ${data.recipientName}`;
    els.text.textContent = data.message;
    els.from.textContent = `De ${data.senderName}`;
    els.designs.hidden = true;
    els.compose.hidden = true;
    els.frame.hidden = true;
    els.envelope.hidden = false;
    openModal();
    els.envelope.focus();
  } catch (error) {
    console.error("No se pudo abrir la carta:", error);
  }
}

function confetti() {
  const colors = ["#ffd98a", "#e2583a", "#ff9db8", "#7fd8ff", "#fff6d8", "#2aa5a0"];
  const box = document.createElement("div");
  box.className = "bc-confeti";
  box.setAttribute("aria-hidden", "true");
  for (let i = 0; i < 46; i++) {
    const piece = document.createElement("i");
    const angle = Math.random() * Math.PI * 2;
    const reach = 120 + Math.random() * 230;
    piece.style.background = colors[i % colors.length];
    piece.style.setProperty("--x", `${Math.cos(angle) * reach}px`);
    piece.style.setProperty("--y", `${Math.sin(angle) * reach + 190}px`);
    piece.style.setProperty("--g", `${400 + Math.random() * 900}deg`);
    piece.style.setProperty("--t", `${1.6 + Math.random() * 1.4}s`);
    box.append(piece);
  }
  els.shell.append(box);
  setTimeout(() => box.remove(), 3200);
}

function openEnvelope() {
  if (els.envelope.classList.contains("abriendo")) return;
  const still = reducedMotion();
  els.envelope.classList.add("abriendo");
  setTimeout(
    () => {
      els.envelope.hidden = true;
      els.frame.hidden = false;
      els.close.focus();
      if (still) return;
      els.card.classList.add("sale");
      confetti();
    },
    still ? 0 : 900,
  );
}

async function sendLetter() {
  const user = getCurrentUser();
  const target = recipient;
  if (!user || !target || !els.shell.dataset.gender) return;
  els.send.disabled = true;
  els.send.textContent = "Enviando…";
  try {
    const letter = await addDoc(collection(db, "birthdayLetters"), {
      senderId: user.uid,
      recipientId: target.uid,
      senderName: target.senderName,
      recipientName: target.name,
      message: els.message.value.trim() || "¡Feliz cumpleaños! 🎉",
      gender: els.shell.dataset.gender,
      createdAt: serverTimestamp(),
    });
    if (target.isFriend) {
      const url = new URL(window.location.href);
      url.hash = `birthday-letter=${letter.id}`;
      const chatId = [user.uid, target.uid].sort().join("_");
      await addDoc(collection(db, "chats", chatId, "messages"), {
        sender: user.uid,
        receiver: target.uid,
        message: `🎂 ${target.senderName} te envió una carta de cumpleaños\n${url}`,
        image: null,
        timestamp: serverTimestamp(),
        read: false,
        readTimestamp: null,
      });
    } else {
      // El chat solo muestra a las amistades: a las demás personas la carta les llega como notificación.
      await addDoc(collection(db, "notifications"), {
        userId: target.uid,
        from: user.uid,
        type: "birthday_letter",
        letterId: letter.id,
        message: `🎂 ${target.senderName} te envió una carta de cumpleaños.`,
        read: false,
        createdAt: serverTimestamp(),
      });
    }
    closeModal();
    alert(target.isFriend ? "La felicitación fue enviada al chat." : "La felicitación fue enviada.");
  } catch (error) {
    alert("No se pudo enviar la felicitación: " + error.message);
  } finally {
    els.send.disabled = false;
    els.send.textContent = "Enviar felicitación";
  }
}

const SOBRE =
  '<svg viewBox="0 0 54 44" aria-hidden="true"><rect x="1" y="5" width="52" height="38" rx="5" fill="#ffe2d3"/><path d="M1 39 23 22h8l22 17a5 5 0 0 1-5 4H6a5 5 0 0 1-5-4Z" fill="#ffc9b5"/><path d="M2 8a5 5 0 0 1 4-3h42a5 5 0 0 1 4 3L30 28a5 5 0 0 1-6 0Z" fill="#fff6ef"/><circle cx="27" cy="27" r="7.5" fill="#e9b44c"/><path d="M27 31s-4-2.5-4-5a2 2 0 0 1 4-1 2 2 0 0 1 4 1c0 2.5-4 5-4 5Z" fill="#8a4a0c"/></svg>';

// Convierte los enlaces de cartas del chat en una tarjeta que se abre sin salir de la aplicación.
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
    const value = textNode.nodeValue;
    const [url, id] = /https?:\/\/[^\s]+birthday-letter=([\w%-]+)/.exec(value) || [];
    if (!id) return;
    const at = value.indexOf(url);
    const link = document.createElement("a");
    link.href = `#birthday-letter=${id}`;
    link.className = "birthday-chat-link";
    link.innerHTML = `${SOBRE}<span><strong>Carta de cumpleaños</strong><small>Toca para abrirla</small></span>`;
    textNode.replaceWith(value.slice(0, at).trimEnd(), link, value.slice(at + url.length));
  });
}

// La carta se inclina un poco siguiendo el cursor.
function tilt(event) {
  if (event.pointerType !== "mouse" || reducedMotion()) return;
  const box = els.frame.getBoundingClientRect();
  els.card.style.setProperty("--giro-y", `${((event.clientX - box.left) / box.width - 0.5) * 9}deg`);
  els.card.style.setProperty("--giro-x", `${(0.5 - (event.clientY - box.top) / box.height) * 7}deg`);
}

export function iniciarCartas() {
  if (!els.modal) return;
  designButtons.forEach((button) => {
    const design = button.dataset.birthdayDesign;
    button.insertAdjacentHTML("afterbegin", ilustracion(design, `mini-${design}`));
    button.addEventListener("click", () => {
      setDesign(design);
      els.frame.hidden = false;
      els.compose.hidden = false;
    });
  });
  els.message.addEventListener("input", () => {
    els.text.textContent = els.message.value;
  });
  els.envelope.addEventListener("click", openEnvelope);
  els.close.addEventListener("click", closeModal);
  els.send.addEventListener("click", sendLetter);
  els.modal.addEventListener("click", (event) => {
    if (event.target.dataset.closeBirthday) closeModal();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !els.modal.classList.contains("hidden")) closeModal();
  });
  els.frame.addEventListener("pointermove", tilt);
  els.frame.addEventListener("pointerleave", () => {
    els.card.style.removeProperty("--giro-x");
    els.card.style.removeProperty("--giro-y");
  });
  window.addEventListener("hashchange", openLetterFromHash);
  // La carga se inicia al activar Inicio, cuando la sesión ya está disponible.
  setTimeout(openLetterFromHash, 350);
  if (elements.chatMessages) {
    new MutationObserver(linkifyBirthdayMessages).observe(elements.chatMessages, {
      childList: true,
      subtree: true,
    });
  }
  linkifyBirthdayMessages();
}
