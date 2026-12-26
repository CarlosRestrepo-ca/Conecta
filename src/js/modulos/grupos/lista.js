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
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  updateDoc,
} from "../../nucleo/supabase/index.js";
import { appendEmpty, communityState, displayName, escapeText } from "../comunidad/comun.js";
import { findVerifiedTutorIds, getGroupUsers, personasState } from "./personas.js";
import { groupChatState, closeGroupChat, openGroupChat } from "./chat.js";

const groupConversationEntries = new Map();
const conversationListObserver = $("usersInMessages")
  ? new MutationObserver(() => {
      const list = $("usersInMessages");
      if (!list) return;
      for (const entry of groupConversationEntries.values()) {
        if (![...list.children].includes(entry)) list.appendChild(entry);
      }
    })
  : null;
// Carga los grupos, prepara las acciones de membresía y enlaza cada grupo con su chat.
async function loadGroups() {
  const list = $("groupsList");
  if (!communityState.activeUser || !list) return;
  closeGroupChat();
  list.replaceChildren();
  const conversationList = $("usersInMessages");
  groupConversationEntries.clear();
  conversationList?.querySelectorAll(".group-conversation-item").forEach((entry) => entry.remove());
  try {
    const snap = await getDocs(
      query(collection(db, "campusGroups"), orderBy("createdAt", "desc"), limit(50)),
    );
    if (snap.empty) return appendEmpty(list, "Aún no hay grupos.");
    for (const item of snap.docs) {
      const group = item.data();
      // Los chats de CIPAS solo se muestran dentro de "Grupos de CIPAS" (para sus integrantes).
      if (group.cipaId || group.type === "cipas") continue;
      const members = group.memberIds || [];
      const isMember = members.includes(communityState.activeUser.uid);
      const isCreator = group.createdBy === communityState.activeUser.uid;
      if (isMember && conversationList) {
        const groupEntry = document.createElement("button");
        groupEntry.type = "button";
        groupEntry.className = "group-conversation-item";
        groupEntry.dataset.groupId = item.id;
        const groupEntryName = document.createElement("strong");
        groupEntryName.textContent = group.name || "Grupo";
        const groupEntryMeta = document.createElement("small");
        groupEntryMeta.textContent = `Chat grupal · ${members.length} integrantes`;
        groupEntry.append(groupEntryName, groupEntryMeta);
        groupEntry.onclick = () => openGroupChat(item.id, group.name || "Grupo", card);
        groupConversationEntries.set(item.id, groupEntry);
        conversationList.appendChild(groupEntry);
      }
      const card = document.createElement("article");
      card.className = "campus-list-item messages-group-card";
      card.dataset.groupId = item.id;
      const heading = document.createElement("div");
      heading.className = "messages-group-heading";
      const title = document.createElement("strong");
      title.textContent = group.name || "Grupo";
      const menuButton = document.createElement("button");
      menuButton.type = "button";
      menuButton.className = "group-menu-toggle";
      menuButton.textContent = "°°°";
      menuButton.setAttribute("aria-label", `Opciones de ${group.name || "grupo"}`);
      heading.append(title, menuButton);
      const category = document.createElement("div");
      category.className = "group-chip-row";
      const addChip = (text, kind) => {
        const chip = document.createElement("span");
        chip.className = `group-chip group-chip-${kind}`;
        chip.textContent = text;
        category.appendChild(chip);
      };
      if (group.career && group.semester) {
        addChip(group.career, "career");
        addChip(group.semester, "semester");
      } else {
        addChip(group.category || "—", "career");
      }
      addChip(`${members.length} integrantes`, "members");
      const controls = document.createElement("div");
      controls.className = "messages-group-actions";
      const join = document.createElement("button");
      join.type = "button";
      join.textContent = isCreator ? "Grupo creado por ti" : isMember ? "Abandonar grupo" : "Unirme";
      join.disabled = isCreator;
      join.className = isMember && !isCreator ? "group-leave-btn" : "group-join-btn";
      join.onclick = async () => {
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
          loadGroups();
        } catch (error) {
          alert(`No se pudo actualizar el grupo: ${error.message}`);
        } finally {
          join.disabled = false;
        }
      };
      controls.appendChild(join);
      const chatButton = document.createElement("button");
      chatButton.type = "button";
      chatButton.textContent = "Abrir chat";
      chatButton.disabled = !isMember;
      chatButton.className = "group-open-btn";
      chatButton.onclick = () => openGroupChat(item.id, group.name || "Grupo", card);
      controls.appendChild(chatButton);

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
          const users = await getGroupUsers();
          users
            .filter(
              (person) =>
                person.uid !== communityState.activeUser.uid &&
                !members.includes(person.uid) &&
                `${person.name} ${person.username}`.toLocaleLowerCase().includes(term),
            )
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
      menuButton.onclick = () => menu.classList.toggle("hidden");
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
        const leave = document.createElement("button");
        leave.type = "button";
        leave.textContent = "Abandonar grupo";
        leave.onclick = () => join.click();
        menu.appendChild(leave);
      }
      const chat = document.createElement("section");
      chat.className = "group-chat-panel hidden";
      chat.innerHTML =
        '<header class="group-chat-header"><button class="group-chat-back" type="button" aria-label="Volver a conversaciones">‹</button><strong class="group-chat-title"></strong></header><div class="group-chat-messages" aria-live="polite"></div><div class="group-chat-attachment-preview"><img class="group-chat-image-preview hidden" alt="Vista previa de imagen"><audio class="group-chat-audio-preview hidden" controls></audio><button class="group-chat-clear-image hidden" type="button">Quitar imagen</button><button class="group-chat-clear-audio hidden" type="button">Quitar audio</button><small class="group-chat-media-status" role="status" aria-live="polite"></small></div><form class="group-chat-form"><label class="group-chat-attach" title="Enviar imagen" aria-label="Enviar imagen">🖼<input class="group-chat-image-input" type="file" accept="image/*"></label><button class="group-chat-record" type="button" aria-label="Grabar audio">🎙</button><input class="group-chat-input" maxlength="2000" autocomplete="off" placeholder="Escribe un mensaje…" aria-label="Mensaje al grupo"><button type="submit">Enviar</button></form>';
      chat.querySelector(".group-chat-back").onclick = closeGroupChat;
      card.append(heading, category, controls, menu, chat);
      // Indicador discreto si el grupo tiene tutores verificados; un fallo no afecta la tarjeta.
      findVerifiedTutorIds(members)
        .then((tutors) => {
          if (!tutors.length || !card.isConnected || card.querySelector(".group-tutor-chip")) return;
          const tutorChip = document.createElement("span");
          tutorChip.className = "group-tutor-chip";
          tutorChip.textContent = "✓ Tutor verificado";
          category.appendChild(tutorChip);
        })
        .catch(() => {});
      list.appendChild(card);
    }
  } catch (error) {
    appendEmpty(list, `No se pudieron cargar grupos: ${error.message}`);
  }
}

export function iniciarGrupos() {
  conversationListObserver?.observe($("usersInMessages"), { childList: true });
  $("groupForm")?.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!communityState.activeUser) return;
    const name = escapeText($("groupName").value);
    const career = escapeText($("groupCareer").value);
    const semester = escapeText($("groupSemester").value);
    if (!name || !career || !semester) return;
    try {
      personasState.groupUsersCache = null;
      const matchingUsers = (await getGroupUsers()).filter(
        (person) => person.career === career && person.semester === semester,
      );
      const memberIds = [
        ...new Set([communityState.activeUser.uid, ...matchingUsers.map((person) => person.uid)]),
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
