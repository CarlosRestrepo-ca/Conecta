// Ayudas de interfaz para los grupos de CIPAS.
import { $ } from "../../nucleo/dom.js";
import { cipasState, MAX_MEMBERS, MIN_MEMBERS, ui } from "./estado.js";

// ---------- Utilidades ----------
export const ms = (value) => value?.toMillis?.() || 0;
export function el(tag, className = "", text = "") {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

export function button(text, className, onClick, disabled = false) {
  const node = el("button", className, text);
  node.type = "button";
  node.disabled = disabled;
  node.onclick = async () => {
    node.disabled = true;
    try {
      await onClick();
    } finally {
      if (node.isConnected) node.disabled = disabled;
    }
  };
  return node;
}

export function setStatus(text, isError = false) {
  const status = $("cipasStatus");
  if (!status) return;
  status.textContent = text;
  status.classList.toggle("is-error", isError);
}

export function setChatNotice(text, isError = false) {
  if (!ui.notice) return;
  ui.notice.textContent = text;
  ui.notice.hidden = !text;
  ui.notice.classList.toggle("is-error", isError);
}

export function scrollChatToEnd() {
  const box = ui.messages;
  if (box) box.scrollTop = box.scrollHeight;
}

export function formatTime(totalSeconds) {
  return `${Math.floor(totalSeconds / 60)}:${String(totalSeconds % 60).padStart(2, "0")}`;
}

export function statusFor(count) {
  if (count >= MAX_MEMBERS) return { kind: "full", text: "Completo" };
  if (count >= MIN_MEMBERS) return { kind: "ready", text: "Mínimo alcanzado" };
  return { kind: "pending", text: `Faltan ${MIN_MEMBERS - count} para el mínimo` };
}

export function memberNamesOf(cipaItem) {
  return Object.values(cipaItem.memberNames || {}).filter(Boolean);
}

export function assertCreator(data) {
  if (data.createdBy !== cipasState.me.uid)
    throw new Error("Solo la persona creadora puede gestionar integrantes.");
}
