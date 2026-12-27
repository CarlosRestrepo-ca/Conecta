// Accesos directos a los chats de mis grupos.
import { $ } from "../../nucleo/dom.js";
import { collection, db, onSnapshot, query, where } from "../../nucleo/supabase/index.js";
import { openChat } from "./chat.js";
import { el } from "./comun.js";
import { cipasState } from "./estado.js";

// ---------- Accesos directos a las CIPAS en Mensajes ----------
export function renderShortcuts(list) {
  const box = $("cipaShortcuts");
  if (!box) return;
  box.replaceChildren();
  if (!list.length) {
    box.hidden = true;
    return;
  }
  list.sort((a, b) => String(a.name || "").localeCompare(String(b.name || ""), "es"));
  box.hidden = false;
  list.forEach((cipaItem) => {
    const link = el("button", "chat-row");
    link.type = "button";
    link.title = `Abrir chat de la CIPAS ${cipaItem.name || ""}`;
    const count = (cipaItem.memberIds || []).length;
    const text = el("span", "chat-row-text");
    text.append(
      el("strong", "chat-row-name", cipaItem.name || "CIPAS"),
      el("small", "chat-row-meta", `${count} integrante${count === 1 ? "" : "s"}`),
    );
    link.append(el("span", "chat-row-avatar is-cipas", "🤝"), text, el("span", "chat-row-tag", "CIPAS"));
    link.onclick = () => openCipaChatShortcut(cipaItem.id);
    box.append(link);
  });
}

export function subscribeShortcuts() {
  cipasState.unsubscribeShortcuts?.();
  cipasState.unsubscribeShortcuts = null;
  if (!cipasState.me) return renderShortcuts([]);
  cipasState.unsubscribeShortcuts = onSnapshot(
    query(collection(db, "cipas"), where("memberIds", "array-contains", cipasState.me.uid)),
    (snap) => renderShortcuts(snap.docs.map((item) => ({ id: item.id, ...item.data() }))),
    () => renderShortcuts([]),
  );
}

// Abre la ventana de CIPAS (cipas-window.js) y, después, el chat de la CIPAS elegida.
function openCipaChatShortcut(cipaId) {
  const toggleButton = $("cipasToggle");
  const body = $("cipasBody");
  if (!toggleButton || !body) return;
  if (body.hidden) toggleButton.click();
  setTimeout(() => openChat(cipaId, { fromMessages: true }), 60);
}
