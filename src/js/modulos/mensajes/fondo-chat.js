// Personaliza el fondo de cada chat normal. Cada persona elige el suyo y lo ve en todos sus dispositivos.
import { elements } from "../../nucleo/elementos.js";
import { getCurrentUser } from "../../nucleo/estado.js";
import { db, doc, serverTimestamp, setDoc } from "../../nucleo/supabase/index.js";
import { chatState } from "./estado-chat.js";
import { openChatPanel, closeChatPanel } from "./panel-chat.js";

// Los colores de cada nombre están en css/modulos/mensajes/fondo-chat.css.
const COLORS = [
  ["", "Original"],
  ["cielo", "Cielo"],
  ["menta", "Menta"],
  ["lavanda", "Lavanda"],
  ["rosa", "Rosa"],
  ["durazno", "Durazno"],
  ["vainilla", "Vainilla"],
  ["agua", "Agua"],
  ["arena", "Arena"],
  ["perla", "Perla"],
];
const isColor = (value) => COLORS.some(([color]) => color && color === value);
const fieldOf = (uid) => `background_${uid}`;
let current = { color: "", figures: true };

function paint({ color, figures }) {
  if (!elements.chatWindow) return;
  if (color) elements.chatWindow.dataset.fondo = color;
  else delete elements.chatWindow.dataset.fondo;
  elements.chatWindow.classList.toggle("con-figuras", Boolean(color && figures));
}

// Se llama al abrir un chat con los ajustes guardados de esa conversación.
export function applyChatBackground(settings = {}) {
  const saved = settings[fieldOf(getCurrentUser()?.uid)];
  current = isColor(saved?.color)
    ? { color: saved.color, figures: saved.figures !== false }
    : { color: "", figures: true };
  paint(current);
}

export function openBackgroundPanel() {
  const uid = getCurrentUser()?.uid;
  const friendId = chatState.chatWithUser;
  if (!uid || !friendId) return;
  let choice = { ...current };
  // Al cerrar sin guardar vuelve el fondo que había.
  const body = openChatPanel("Personalizar chat", "is-fondo", () => paint(current));
  body.innerHTML =
    '<p class="chat-fondo-ayuda">Elige un color. Solo tú verás este fondo.</p><div class="chat-fondo-colores" role="group" aria-label="Color de fondo"></div><label class="chat-fondo-figuras"><input type="checkbox"><span>Escudo de la Universidad y figuritas</span></label><p class="chat-fondo-aviso" role="status"></p><button type="button" class="chat-fondo-guardar">Guardar</button>';
  const list = body.querySelector(".chat-fondo-colores");
  const figures = body.querySelector("input");
  const notice = body.querySelector(".chat-fondo-aviso");
  const save = body.querySelector(".chat-fondo-guardar");

  const show = () => {
    paint(choice);
    figures.checked = Boolean(choice.color) && choice.figures;
    figures.disabled = !choice.color;
    list.querySelectorAll("button").forEach((button) => {
      button.setAttribute("aria-pressed", String(button.dataset.color === choice.color));
    });
  };
  COLORS.forEach(([color, label]) => {
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.color = color;
    button.innerHTML = `<i data-fondo="${color}" aria-hidden="true"></i><span>${label}</span>`;
    button.addEventListener("click", () => {
      choice = { ...choice, color };
      show();
    });
    list.append(button);
  });
  figures.addEventListener("change", () => {
    choice = { ...choice, figures: figures.checked };
    show();
  });
  save.addEventListener("click", async () => {
    save.disabled = true;
    notice.textContent = "";
    try {
      await setDoc(
        doc(db, "chatSettings", [uid, friendId].sort().join("_")),
        { [fieldOf(uid)]: choice, updatedAt: serverTimestamp() },
        { merge: true },
      );
      if (chatState.chatWithUser !== friendId) return;
      current = choice;
      closeChatPanel();
    } catch (error) {
      notice.textContent = `No se pudo guardar: ${error.message}`;
      save.disabled = false;
    }
  });
  show();
}
