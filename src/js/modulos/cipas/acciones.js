// Crear, unirse, aceptar, abandonar y eliminar grupos.
import {
  collection,
  db,
  deleteDoc,
  doc,
  getDocs,
  serverTimestamp,
  setDoc,
} from "../../nucleo/supabase/index.js";
import { closeChat } from "./chat.js";
import { mutateCipa, notify } from "./datos.js";
import { assertCreator, setStatus } from "./comun.js";
import { cipasState, MAX_MEMBERS, MIN_MEMBERS, searchValues } from "./estado.js";

// ---------- Acciones de membresía ----------
export async function createCipa(name) {
  const cipaRef = doc(collection(db, "cipas"));
  const chatRef = doc(collection(db, "campusGroups"));
  await setDoc(chatRef, {
    name,
    career: cipasState.profile.career,
    type: "cipas",
    cipaId: cipaRef.id,
    category: `CIPAS · ${cipasState.profile.career}`,
    createdBy: cipasState.me.uid,
    memberIds: [cipasState.me.uid],
    createdAt: serverTimestamp(),
  });
  await setDoc(cipaRef, {
    name,
    career: cipasState.profile.career,
    createdBy: cipasState.me.uid,
    createdByName: cipasState.profile.name,
    memberIds: [cipasState.me.uid],
    memberNames: { [cipasState.me.uid]: cipasState.profile.name },
    requestIds: [],
    requestNames: {},
    chatId: chatRef.id,
    minMembers: MIN_MEMBERS,
    maxMembers: MAX_MEMBERS,
    createdAt: serverTimestamp(),
  });
}

export async function requestJoin(cipaItem) {
  try {
    let changed = false;
    await mutateCipa(cipaItem.id, (data) => {
      const members = data.memberIds || [];
      if (members.includes(cipasState.me.uid)) throw new Error("Ya eres integrante de esta CIPAS.");
      if (members.length >= MAX_MEMBERS)
        throw new Error(`La CIPAS ya está completa (${MAX_MEMBERS} / ${MAX_MEMBERS}).`);
      const requests = data.requestIds || [];
      if (requests.includes(cipasState.me.uid)) return null;
      changed = true;
      return {
        cipaItem: {
          requestIds: [...requests, cipasState.me.uid],
          requestNames: { ...(data.requestNames || {}), [cipasState.me.uid]: cipasState.profile.name },
        },
      };
    });
    if (changed) {
      await notify(
        cipaItem.createdBy,
        "cipa_request",
        `${cipasState.profile.name} quiere unirse a la CIPAS “${cipaItem.name}”.`,
        cipaItem.id,
      );
      setStatus("Solicitud enviada. Espera a que la persona creadora la acepte.");
    } else {
      setStatus("Ya enviaste una solicitud para esta CIPAS.");
    }
  } catch (error) {
    setStatus(`No se pudo enviar la solicitud: ${error.message}`, true);
  }
}

export async function acceptRequest(cipaItem, uid) {
  try {
    let accepted = false;
    await mutateCipa(cipaItem.id, (data) => {
      assertCreator(data);
      const members = data.memberIds || [];
      const requests = (data.requestIds || []).filter((id) => id !== uid);
      const requestNames = { ...(data.requestNames || {}) };
      const name = requestNames[uid] || "Estudiante";
      delete requestNames[uid];
      if (members.includes(uid)) return { cipaItem: { requestIds: requests, requestNames } };
      if (members.length >= MAX_MEMBERS)
        throw new Error(`La CIPAS ya tiene ${MAX_MEMBERS} integrantes; no puedes aceptar más.`);
      accepted = true;
      const nextMembers = [...members, uid];
      return {
        cipaItem: {
          memberIds: nextMembers,
          memberNames: { ...(data.memberNames || {}), [uid]: name },
          requestIds: requests,
          requestNames,
        },
        chat: { memberIds: nextMembers },
      };
    });
    if (accepted)
      await notify(uid, "cipa_accepted", `Fuiste aceptado en la CIPAS “${cipaItem.name}”.`, cipaItem.id);
    setStatus("Solicitud gestionada.");
  } catch (error) {
    setStatus(`No se pudo aceptar la solicitud: ${error.message}`, true);
  }
}

export async function rejectRequest(cipaItem, uid) {
  try {
    await mutateCipa(cipaItem.id, (data) => {
      assertCreator(data);
      const requestNames = { ...(data.requestNames || {}) };
      delete requestNames[uid];
      return { cipaItem: { requestIds: (data.requestIds || []).filter((id) => id !== uid), requestNames } };
    });
    setStatus("Solicitud rechazada.");
  } catch (error) {
    setStatus(`No se pudo rechazar la solicitud: ${error.message}`, true);
  }
}

export async function addMember(cipaItem, person) {
  try {
    await mutateCipa(cipaItem.id, (data) => {
      assertCreator(data);
      const members = data.memberIds || [];
      if (members.includes(person.uid)) throw new Error("Esa persona ya es integrante.");
      if (members.length >= MAX_MEMBERS) throw new Error(`La CIPAS ya tiene ${MAX_MEMBERS} integrantes.`);
      const nextMembers = [...members, person.uid];
      const requestNames = { ...(data.requestNames || {}) };
      delete requestNames[person.uid];
      return {
        cipaItem: {
          memberIds: nextMembers,
          memberNames: { ...(data.memberNames || {}), [person.uid]: person.name },
          requestIds: (data.requestIds || []).filter((id) => id !== person.uid),
          requestNames,
        },
        chat: { memberIds: nextMembers },
      };
    });
    searchValues.set(cipaItem.id, "");
    await notify(
      person.uid,
      "cipa_added",
      `${cipasState.profile.name} te añadió a la CIPAS “${cipaItem.name}”.`,
      cipaItem.id,
    );
    setStatus(`${person.name} fue añadido a la CIPAS.`);
  } catch (error) {
    setStatus(`No se pudo añadir al integrante: ${error.message}`, true);
  }
}

export async function leaveCipa(cipaItem) {
  if (!confirm(`¿Abandonar la CIPAS “${cipaItem.name}”?`)) return;
  try {
    await mutateCipa(cipaItem.id, (data) => {
      if (data.createdBy === cipasState.me.uid)
        throw new Error("La persona creadora no puede abandonar la CIPAS; elimínala si ya no se usará.");
      const members = data.memberIds || [];
      if (!members.includes(cipasState.me.uid)) return null;
      const nextMembers = members.filter((id) => id !== cipasState.me.uid);
      const memberNames = { ...(data.memberNames || {}) };
      delete memberNames[cipasState.me.uid];
      return { cipaItem: { memberIds: nextMembers, memberNames }, chat: { memberIds: nextMembers } };
    });
    if (cipasState.chatCipaId === cipaItem.id) closeChat();
    setStatus("Has abandonado la CIPAS.");
  } catch (error) {
    setStatus(`No se pudo abandonar la CIPAS: ${error.message}`, true);
  }
}

export async function deleteCipa(cipaItem) {
  if (!confirm(`¿Eliminar la CIPAS “${cipaItem.name}” y su chat para todos?`)) return;
  try {
    if (cipaItem.chatId) {
      const messagesSnap = await getDocs(collection(db, "campusGroups", cipaItem.chatId, "messages"));
      await Promise.all(messagesSnap.docs.map((message) => deleteDoc(message.ref)));
      await deleteDoc(doc(db, "campusGroups", cipaItem.chatId));
    }
    await deleteDoc(doc(db, "cipas", cipaItem.id));
    if (cipasState.chatCipaId === cipaItem.id) closeChat();
    if (cipasState.managingId === cipaItem.id) cipasState.managingId = null;
    setStatus("CIPAS eliminada.");
  } catch (error) {
    setStatus(`No se pudo eliminar la CIPAS: ${error.message}`, true);
  }
}
