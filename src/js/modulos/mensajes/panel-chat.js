// Panel que se abre dentro del chat normal: muestra lo compartido o la personalización.
import { elements } from "../../nucleo/elementos.js";

let panel = null;
let onClose = null;

export function closeChatPanel() {
  if (!panel) return;
  panel.remove();
  panel = null;
  const done = onClose;
  onClose = null;
  done?.();
}

// Abre un panel vacío con su título y el botón de volver; devuelve el espacio para el contenido.
export function openChatPanel(title, className, whenClosed) {
  closeChatPanel();
  onClose = whenClosed || null;
  panel = document.createElement("section");
  panel.className = `chat-panel ${className}`;
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-label", title);
  const header = document.createElement("div");
  header.className = "chat-panel-cabecera";
  const back = document.createElement("button");
  back.type = "button";
  back.className = "chat-panel-volver";
  back.setAttribute("aria-label", "Volver al chat");
  back.textContent = "‹";
  back.addEventListener("click", closeChatPanel);
  const heading = document.createElement("h4");
  heading.textContent = title;
  header.append(back, heading);
  const body = document.createElement("div");
  body.className = "chat-panel-cuerpo";
  panel.append(header, body);
  panel.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeChatPanel();
  });
  elements.chatWindow.append(panel);
  back.focus({ preventScroll: true });
  return body;
}
