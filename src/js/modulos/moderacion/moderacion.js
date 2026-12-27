// Reportar y bloquear personas.
import { $ } from "../../nucleo/dom.js";
import {
  addDoc,
  collection,
  db,
  doc,
  getDoc,
  getPeople,
  runTransaction,
  serverTimestamp,
  updateDoc,
} from "../../nucleo/supabase/index.js";
import { findMembers } from "../grupos/personas.js";
import { appendEmpty, communityState, displayName, escapeText } from "../comunidad/comun.js";

// Los reportes se guardan como registros privados; los bloqueos se asocian a la cuenta que los crea.
const moderationSearch = $("moderationUserSearch");
const moderationUid = $("moderationUid");
const moderationSuggestions = $("moderationSuggestions");
export async function renderBlockedUsers() {
  const list = $("blockedUsersList");
  if (!communityState.activeUser || !list) return;
  list.replaceChildren();
  try {
    const snap = await getDoc(doc(db, "users", communityState.activeUser.uid));
    const blocked = snap.exists() ? snap.data().blockedUsers || [] : [];
    if (!blocked.length) return appendEmpty(list, "No has bloqueado usuarios.");
    const people = await getPeople(blocked);
    blocked.forEach((uid) => {
      const row = document.createElement("div");
      row.className = "campus-list-item";
      const label = document.createElement("span");
      label.textContent = people.has(uid) ? displayName(people.get(uid).data()) : "Usuario";
      const unblock = document.createElement("button");
      unblock.textContent = "Desbloquear";
      unblock.onclick = async () => {
        const latest = await getDoc(doc(db, "users", communityState.activeUser.uid));
        await updateDoc(doc(db, "users", communityState.activeUser.uid), {
          blockedUsers: (latest.data()?.blockedUsers || []).filter((item) => item !== uid),
        });
        renderBlockedUsers();
        window.activateTab?.("home");
      };
      row.append(label, unblock);
      list.appendChild(row);
    });
  } catch (error) {
    appendEmpty(list, `No se pudo leer la lista: ${error.message}`);
  }
}

export function iniciarModeracion() {
  moderationSearch?.addEventListener("input", async () => {
    if (moderationUid) moderationUid.value = "";
    if (!moderationSuggestions) return;
    moderationSuggestions.replaceChildren();
    const term = moderationSearch.value.trim().toLocaleLowerCase();
    if (!term) return;
    try {
      await new Promise((resolve) => setTimeout(resolve, 300));
      if (moderationSearch.value.trim().toLocaleLowerCase() !== term) return;
      const people = await findMembers(term, 20);
      if (moderationSearch.value.trim().toLocaleLowerCase() !== term) return;
      moderationSuggestions.replaceChildren();
      const matches = people
        .filter((person) => person.uid !== communityState.activeUser?.uid)
        .sort(
          (first, second) =>
            Number(!first.name.toLocaleLowerCase().startsWith(term)) -
            Number(!second.name.toLocaleLowerCase().startsWith(term)),
        )
        .slice(0, 8);
      if (!matches.length) return appendEmpty(moderationSuggestions, "No se encontraron personas.");
      matches.forEach((person) => {
        const option = document.createElement("button");
        option.type = "button";
        option.setAttribute("role", "option");
        option.textContent = person.name + (person.username ? ` · @${person.username}` : "");
        option.addEventListener("click", () => {
          moderationSearch.value = person.name;
          moderationUid.value = person.uid;
          moderationSuggestions.replaceChildren();
        });
        moderationSuggestions.appendChild(option);
      });
    } catch (error) {
      appendEmpty(moderationSuggestions, `No se pudieron buscar usuarios: ${error.message}`);
    }
  });
  $("moderationForm")?.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!communityState.activeUser) return;
    const reportedUid = escapeText(moderationUid?.value);
    if (!reportedUid || reportedUid === communityState.activeUser.uid)
      return alert("Busca y selecciona a una persona de la lista.");
    try {
      await addDoc(collection(db, "userReports"), {
        reporterUid: communityState.activeUser.uid,
        reportedUid,
        reason: $("reportReason").value,
        status: "open",
        createdAt: serverTimestamp(),
      });
      $("moderationStatus").textContent = "Reporte enviado. Gracias por ayudar a cuidar la comunidad.";
    } catch (error) {
      alert(`No se pudo enviar el reporte: ${error.message}`);
    }
  });
  $("blockUserBtn")?.addEventListener("click", async () => {
    if (!communityState.activeUser) return;
    const blockedUid = escapeText(moderationUid?.value);
    if (!blockedUid || blockedUid === communityState.activeUser.uid)
      return alert("Busca y selecciona a una persona de la lista.");
    try {
      await runTransaction(db, async (transaction) => {
        const ref = doc(db, "users", communityState.activeUser.uid);
        const snap = await transaction.get(ref);
        const blocked = new Set(snap.exists() ? snap.data().blockedUsers || [] : []);
        blocked.add(blockedUid);
        transaction.update(ref, { blockedUsers: [...blocked] });
      });
      $("moderationStatus").textContent = "Usuario bloqueado en esta cuenta.";
      renderBlockedUsers();
      window.activateTab?.("home");
    } catch (error) {
      alert(`No se pudo bloquear al usuario: ${error.message}`);
    }
  });
}
