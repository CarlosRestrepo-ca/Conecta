// Lista de grupos, integrantes y creación de grupos.
import { $ } from "../../nucleo/dom.js";
import {
  addDoc,
  collection,
  db,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  listClassmates,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  updateDoc,
} from "../../nucleo/supabase/index.js";
import { appendEmpty, communityState, displayName, escapeText } from "../comunidad/comun.js";
import { findMembers, findVerifiedTutorIds, avatarColor, initialsOf } from "./personas.js";
import { groupChatState, closeGroupChat, openGroupChat } from "./chat.js";

let visibleTab = "mine";
// Solo la carga más reciente escribe en la lista.
let groupsLoadId = 0;

// Muestra "Mis grupos" o "Explorar" y actualiza los contadores.
function showGroupsTab(tab = visibleTab) {
  visibleTab = tab;
  const list = $("groupsList");
  if (!list) return;
  const cards = [...list.querySelectorAll(".messages-group-card")];
  const mine = cards.filter((card) => card.dataset.member === "true").length;
  $("groupsMineCount").textContent = mine || "";
  $("groupsExploreCount").textContent = cards.length - mine || "";
  $("groupsTabMine").setAttribute("aria-selected", String(tab === "mine"));
  $("groupsTabExplore").setAttribute("aria-selected", String(tab === "explore"));
  let shown = 0;
  for (const card of cards) {
    card.hidden = (card.dataset.member === "true") !== (tab === "mine");
    if (!card.hidden) shown++;
  }
  list.querySelector(".groups-empty")?.remove();
  if (shown || list.dataset.state !== "ready") return;
  const empty = document.createElement("p");
  empty.className = "groups-empty";
  empty.textContent =
    tab === "mine"
      ? "Aún no estás en ningún grupo. Crea uno o búscalo en Explorar."
      : "No hay más grupos para unirte por ahora.";
  list.appendChild(empty);
}

// Abre o cierra el formulario; al abrirlo propone la carrera y el semestre del perfil.
async function toggleGroupForm(open) {
  const form = $("groupForm");
  form.hidden = !open;
  $("groupCreateToggle").setAttribute("aria-expanded", String(open));
  $("groupCreateToggle").hidden = open;
  if (!open || !communityState.activeUser) return;
  $("groupName").focus();
  try {
    const snap = await getDoc(doc(db, "users", communityState.activeUser.uid));
    const profile = snap.data()?.profile || {};
    if (!$("groupCareer").value) $("groupCareer").value = profile.career || "";
    if (!$("groupSemester").value) $("groupSemester").value = profile.semester || "";
  } catch {
    // Sin perfil a mano, la persona elige los dos campos.
  }
}

// Círculo con las iniciales del grupo.
function groupAvatar(id, name) {
  const avatar = document.createElement("span");
  avatar.className = "chat-row-avatar";
  avatar.setAttribute("aria-hidden", "true");
  avatar.dataset.noTranslate = "";
  avatar.style.background = avatarColor(id);
  avatar.textContent = initialsOf(name);
  return avatar;
}

const countText = (count) => `${count} integrante${count === 1 ? "" : "s"}`;

// Carga los grupos, prepara las acciones de membresía y enlaza cada grupo con su chat.
async function loadGroups() {
  const list = $("groupsList");
  if (!communityState.activeUser || !list) return;
  closeGroupChat();
  list.replaceChildren();
  list.dataset.state = "loading";
  const loadId = ++groupsLoadId;
  const shortcuts = $("groupShortcuts");
  try {
    const snap = await getDocs(
      query(collection(db, "campusGroups"), orderBy("createdAt", "desc"), limit(50)),
    );
    if (loadId !== groupsLoadId) return;
    shortcuts?.replaceChildren();
    for (const item of snap.docs) {
      const group = item.data();
      // Los chats de CIPAS solo se muestran dentro de "Grupos de CIPAS" (para sus integrantes).
      if (group.cipaId || group.type === "cipas") continue;
      const members = group.memberIds || [];
      const isMember = members.includes(communityState.activeUser.uid);
      const isCreator = group.createdBy === communityState.activeUser.uid;
      const groupName = group.name || "Grupo";
      const studies = [group.career, group.semester].filter(Boolean).join(" · ") || group.category || "";
      if (isMember && shortcuts) {
        const entry = document.createElement("button");
        entry.type = "button";
        entry.className = "chat-row group-conversation-item";
        entry.dataset.groupId = item.id;
        entry.title = `Abrir chat de ${groupName}`;
        const text = document.createElement("span");
        text.className = "chat-row-text";
        const name = document.createElement("strong");
        name.className = "chat-row-name";
        name.textContent = groupName;
        const meta = document.createElement("small");
        meta.className = "chat-row-meta";
        meta.textContent = countText(members.length);
        text.append(name, meta);
        entry.append(groupAvatar(item.id, groupName), text);
        entry.onclick = () => openGroupChat(item.id, groupName, card);
        shortcuts.appendChild(entry);
      }
      const card = document.createElement("article");
      card.className = "campus-list-item messages-group-card";
      card.dataset.groupId = item.id;
      card.dataset.member = String(isMember);
      const heading = document.createElement("div");
      heading.className = "messages-group-heading";
      const headingText = document.createElement("div");
      headingText.className = "messages-group-info";
      const title = document.createElement("strong");
      title.textContent = groupName;
      const studiesLine = document.createElement("small");
      studiesLine.textContent = studies;
      headingText.append(title, studiesLine);
      heading.append(groupAvatar(item.id, groupName), headingText);
      const menuButton = document.createElement("button");
      menuButton.type = "button";
      menuButton.className = "group-menu-toggle";
      menuButton.textContent = "⋯";
      menuButton.setAttribute("aria-label", `Opciones de ${groupName}`);
      menuButton.setAttribute("aria-expanded", "false");
      if (isMember) heading.append(menuButton);
      const chips = document.createElement("div");
      chips.className = "group-chip-row";
      const addChip = (text, kind) => {
        const chip = document.createElement("span");
        chip.className = `group-chip group-chip-${kind}`;
        chip.textContent = text;
        chips.appendChild(chip);
      };
      addChip(countText(members.length), "members");
      if (isCreator) addChip("Creado por ti", "owner");
      const controls = document.createElement("div");
      controls.className = "messages-group-actions";
      const join = document.createElement("button");
      join.type = "button";
      join.textContent = isMember ? "Abandonar grupo" : "Unirme";
      join.className = isMember ? "danger-action" : "group-join-btn";
      join.onclick = async () => {
        if (isMember && !confirm(`¿Abandonar el grupo “${groupName}”?`)) return;
        join.disabled = true;
        try {
          await runTransaction(db, async (transaction) => {
            const ref = doc(db, "campusGroups", item.id);
            const fresh = await transaction.get(ref);
            if (!fresh.exists()) throw new Error("El grupo ya no existe.");
            const latest = new Set(fresh.data().memberIds || []);
            if (latest.has(communityState.activeUser.uid)) {
              if (fresh.data().createdBy === communityState.activeUser.uid)
                throw new Error(
                  "La persona creadora no puede abandonar el grupo; elimínalo si ya no se usará.",
                );
              latest.delete(communityState.activeUser.uid);
            } else latest.add(communityState.activeUser.uid);
            transaction.update(ref, { memberIds: [...latest] });
          });
          visibleTab = "mine";
          loadGroups();
        } catch (error) {
          alert(`No se pudo actualizar el grupo: ${error.message}`);
        } finally {
          join.disabled = false;
        }
      };
      const chatButton = document.createElement("button");
      chatButton.type = "button";
      chatButton.textContent = "Abrir chat";
      chatButton.className = "group-open-btn";
      chatButton.onclick = () => openGroupChat(item.id, group.name || "Grupo", card);
      controls.appendChild(isMember ? chatButton : join);

      const menu = document.createElement("div");
      menu.className = "group-management-menu hidden";
      const memberSearch = document.createElement("input");
      memberSearch.type = "search";
      memberSearch.placeholder = "Buscar persona por nombre";
      memberSearch.setAttribute("aria-label", "Buscar miembro por nombre");
      const suggestions = document.createElement("div");
      suggestions.className = "group-member-suggestions";
      const addMember = document.createElement("button");
      addMember.type = "button";
      addMember.textContent = "Añadir miembro";
      addMember.disabled = true;
      let selectedMember = null;
      memberSearch.oninput = async () => {
        selectedMember = null;
        addMember.disabled = true;
        suggestions.replaceChildren();
        const term = memberSearch.value.trim().toLocaleLowerCase();
        if (term.length < 2) return;
        try {
          await new Promise((resolve) => setTimeout(resolve, 300));
          if (memberSearch.value.trim().toLocaleLowerCase() !== term) return;
          const users = await findMembers(term, 20 + members.length);
          if (memberSearch.value.trim().toLocaleLowerCase() !== term) return;
          suggestions.replaceChildren();
          users
            .filter((person) => person.uid !== communityState.activeUser.uid && !members.includes(person.uid))
            .slice(0, 6)
            .forEach((person) => {
              const option = document.createElement("button");
              option.type = "button";
              option.textContent = person.name + (person.username ? ` · @${person.username}` : "");
              option.onclick = () => {
                selectedMember = person;
                memberSearch.value = person.name;
                addMember.disabled = false;
                suggestions.replaceChildren();
              };
              suggestions.appendChild(option);
            });
          if (!suggestions.childElementCount) appendEmpty(suggestions, "No se encontraron personas.");
        } catch (error) {
          appendEmpty(suggestions, `No se pudieron buscar usuarios: ${error.message}`);
        }
      };
      addMember.onclick = async () => {
        if (!selectedMember) return;
        addMember.disabled = true;
        try {
          await runTransaction(db, async (transaction) => {
            const ref = doc(db, "campusGroups", item.id);
            const fresh = await transaction.get(ref);
            if (!fresh.exists()) throw new Error("El grupo ya no existe.");
            if (fresh.data().createdBy !== communityState.activeUser.uid)
              throw new Error("Solo la persona creadora puede añadir miembros.");
            const nextMembers = new Set(fresh.data().memberIds || []);
            nextMembers.add(selectedMember.uid);
            transaction.update(ref, { memberIds: [...nextMembers] });
          });
          loadGroups();
        } catch (error) {
          addMember.disabled = false;
          alert(`No se pudo añadir al miembro: ${error.message}`);
        }
      };
      menuButton.onclick = () => {
        const open = !menu.classList.toggle("hidden");
        menuButton.setAttribute("aria-expanded", String(open));
      };
      if (isCreator) {
        const renameInput = document.createElement("input");
        renameInput.type = "text";
        renameInput.maxLength = 60;
        renameInput.value = group.name || "";
        renameInput.placeholder = "Nombre del grupo";
        renameInput.setAttribute("aria-label", "Nombre del grupo");
        const renameGroup = document.createElement("button");
        renameGroup.type = "button";
        renameGroup.textContent = "Guardar nombre";
        renameGroup.onclick = async () => {
          const nextName = escapeText(renameInput.value);
          if (!nextName) return alert("Escribe un nombre para el grupo.");
          renameGroup.disabled = true;
          try {
            await updateDoc(doc(db, "campusGroups", item.id), { name: nextName });
            loadGroups();
          } catch (error) {
            alert(`No se pudo cambiar el nombre: ${error.message}`);
          } finally {
            renameGroup.disabled = false;
          }
        };
        menu.append(renameInput, renameGroup, memberSearch, suggestions, addMember);
        const removeGroup = document.createElement("button");
        removeGroup.type = "button";
        removeGroup.className = "danger-action";
        removeGroup.textContent = "Eliminar grupo";
        removeGroup.onclick = async () => {
          if (!confirm(`¿Eliminar el grupo “${group.name || "Grupo"}” para todos?`)) return;
          try {
            const messageSnap = await getDocs(collection(db, "campusGroups", item.id, "messages"));
            await Promise.all(messageSnap.docs.map((message) => deleteDoc(message.ref)));
            await deleteDoc(doc(db, "campusGroups", item.id));
            loadGroups();
          } catch (error) {
            alert(`No se pudo eliminar el grupo: ${error.message}`);
          }
        };
        menu.appendChild(removeGroup);
      } else if (isMember) {
        menu.appendChild(join);
      }
      const chat = document.createElement("section");
      chat.className = "group-chat-panel hidden";
      chat.innerHTML =
        '<header class="group-chat-header"><button class="group-chat-back" type="button" aria-label="Volver a conversaciones">‹</button><strong class="group-chat-title"></strong></header><div class="group-chat-messages" aria-live="polite"></div><div class="group-chat-attachment-preview"><img class="group-chat-image-preview hidden" alt="Vista previa de imagen"><audio class="group-chat-audio-preview hidden" controls></audio><button class="group-chat-clear-image hidden" type="button">Quitar imagen</button><button class="group-chat-clear-audio hidden" type="button">Quitar audio</button><div class="group-chat-file-preview hidden"><span data-no-translate></span><button type="button" aria-label="Quitar archivo">×</button></div><small class="group-chat-media-status" role="status" aria-live="polite"></small></div><form class="group-chat-form"><label class="group-chat-attach" title="Enviar imagen" aria-label="Enviar imagen"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 19V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2ZM8.5 13.5 11 16.51 14.5 12 19 18H5l3.5-4.5ZM8 8a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3Z"/></svg><input class="group-chat-image-input" type="file" accept="image/*"></label><label class="group-chat-attach" title="Enviar PDF o Word (máximo 10 MB)" aria-label="Enviar PDF o Word"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M16.5 6v11.5a4 4 0 0 1-8 0V5a2.5 2.5 0 0 1 5 0v10.5a1 1 0 0 1-2 0V6H10v9.5a2.5 2.5 0 0 0 5 0V5a4 4 0 0 0-8 0v12.5a5.5 5.5 0 0 0 11 0V6h-1.5Z"/></svg><input class="group-chat-file-input" type="file" accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"></label><button class="group-chat-record" type="button" aria-label="Grabar audio"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 14a3 3 0 0 0 3-3V5a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3Zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.92V21h2v-3.08A7 7 0 0 0 19 11h-2Z"/></svg></button><input class="group-chat-input" maxlength="2000" autocomplete="off" enterkeyhint="send" placeholder="Escribe un mensaje..." aria-label="Mensaje al grupo"><button type="submit" aria-label="Enviar mensaje" title="Enviar mensaje"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.01 21 23 12 2.01 3 2 10l15 2-15 2z"/></svg></button></form>';
      chat.querySelector(".group-chat-back").onclick = closeGroupChat;
      card.append(heading, chips, controls, menu, chat);
      // Indicador discreto si el grupo tiene tutores verificados; un fallo no afecta la tarjeta.
      findVerifiedTutorIds(members)
        .then((tutors) => {
          if (!tutors.length || !card.isConnected || card.querySelector(".group-tutor-chip")) return;
          const tutorChip = document.createElement("span");
          tutorChip.className = "group-tutor-chip";
          tutorChip.textContent = "✓ Tutor verificado";
          chips.appendChild(tutorChip);
        })
        .catch(() => {});
      list.appendChild(card);
    }
    list.dataset.state = "ready";
    showGroupsTab();
  } catch (error) {
    if (loadId !== groupsLoadId) return;
    appendEmpty(list, `No se pudieron cargar grupos: ${error.message}`);
  }
}

export function iniciarGrupos() {
  $("groupsTabMine")?.addEventListener("click", () => showGroupsTab("mine"));
  $("groupsTabExplore")?.addEventListener("click", () => showGroupsTab("explore"));
  $("groupCreateToggle")?.addEventListener("click", () => toggleGroupForm(true));
  $("groupFormCancel")?.addEventListener("click", () => {
    $("groupForm").reset();
    toggleGroupForm(false);
  });
  $("groupForm")?.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!communityState.activeUser) return;
    const name = escapeText($("groupName").value);
    const career = escapeText($("groupCareer").value);
    const semester = escapeText($("groupSemester").value);
    if (!name || !career || !semester) return;
    const submit = event.target.querySelector("button[type='submit']");
    submit.disabled = true;
    try {
      const classmates = await listClassmates(career, semester);
      const memberIds = [
        ...new Set([communityState.activeUser.uid, ...classmates.map((person) => person.id)]),
      ];
      const creatorSnap = await getDoc(doc(db, "users", communityState.activeUser.uid));
      const creatorName = creatorSnap.exists()
        ? displayName(creatorSnap.data())
        : communityState.activeUser.displayName || "Estudiante";
      const groupRef = await addDoc(collection(db, "campusGroups"), {
        name,
        career,
        semester,
        type: "academic",
        category: `${career} · ${semester}`,
        createdBy: communityState.activeUser.uid,
        memberIds,
        createdAt: serverTimestamp(),
      });
      event.target.reset();
      toggleGroupForm(false);
      visibleTab = "mine";
      loadGroups();

      const addedIds = memberIds.filter((uid) => uid !== communityState.activeUser.uid);
      try {
        await Promise.all(
          addedIds.map((uid) =>
            addDoc(collection(db, "notifications"), {
              to: uid,
              userId: uid,
              recipientId: uid,
              from: communityState.activeUser.uid,
              senderId: communityState.activeUser.uid,
              type: "group_added",
              message: `${creatorName} te añadió al grupo “${name}” (${career}, ${semester}).`,
              text: `${creatorName} te añadió al grupo “${name}” (${career}, ${semester}).`,
              groupId: groupRef.id,
              read: false,
              createdAt: serverTimestamp(),
              timestamp: serverTimestamp(),
            }),
          ),
        );
      } catch (notificationError) {
        console.warn(
          "El grupo se creó, pero no se pudieron guardar todas las notificaciones:",
          notificationError,
        );
        alert("El grupo se creó, pero no se pudieron enviar todas las notificaciones a sus integrantes.");
      }
    } catch (error) {
      alert(`No se pudo crear el grupo: ${error.message}`);
    } finally {
      submit.disabled = false;
    }
  });
  $("btnMessages")?.addEventListener("click", loadGroups);
  // Abre el chat grupal desde una notificación de mensaje privado y resalta el mensaje.
  window.openCampusGroupFromNotification = async (groupId, messageId = "") => {
    if (!communityState.activeUser || !groupId) return;
    groupChatState.pendingFocusMessageId = messageId || "";
    await loadGroups();
    const card = $("groupsList")?.querySelector(
      `.messages-group-card[data-group-id="${CSS.escape(groupId)}"]`,
    );
    if (!card) return;
    const name = card.querySelector(".messages-group-heading strong")?.textContent || "Grupo";
    openGroupChat(groupId, name, card);
  };
}
