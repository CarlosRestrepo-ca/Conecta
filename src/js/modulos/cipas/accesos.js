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
  box.append(el("p", "cipaui-shortcuts-title", "Mis CIPAS"));
  list.forEach((cipaItem) => {
    const link = el("button", "cipaui-shortcut");
    link.type = "button";
    link.title = `Abrir chat de la CIPAS ${cipaItem.name || ""}`;
    link.append(
      el("span", "cipaui-shortcut-icon", "🤝"),
      el("span", "cipaui-shortcut-name", cipaItem.name || "CIPAS"),
      el("small", "cipaui-shortcut-meta", `${(cipaItem.memberIds || []).length} integrantes · Chat`),
    );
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
  setTimeout(() => openChat(cipaId), 60);
}
