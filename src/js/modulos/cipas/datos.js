// Consultas y cambios de los grupos de CIPAS en la base de datos.
import { $ } from "../../nucleo/dom.js";
import {
  addDoc,
  collection,
  db,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  where,
} from "../../nucleo/supabase/index.js";
import { renderList } from "./lista.js";
import { ms, setStatus } from "./comun.js";
import { cipasState } from "./estado.js";

// Ejecuta un cambio sobre la CIPAS y su chat en una sola transacción.
// `mutate` recibe los datos actuales y devuelve { cipaItem, chat } o null si no hay cambios.
export async function mutateCipa(cipaId, mutate) {
  await runTransaction(db, async (transaction) => {
    const cipaRef = doc(db, "cipas", cipaId);
    const cipaSnap = await transaction.get(cipaRef);
    if (!cipaSnap.exists()) throw new Error("La CIPAS ya no existe.");
    const data = cipaSnap.data();
    const chatRef = data.chatId ? doc(db, "campusGroups", data.chatId) : null;
    const chatSnap = chatRef ? await transaction.get(chatRef) : null;
    const changes = mutate(data);
    if (!changes) return;
    transaction.update(cipaRef, changes.cipaItem);
    if (chatRef && chatSnap?.exists() && changes.chat) transaction.update(chatRef, changes.chat);
  });
}

export async function notify(uid, type, message, cipaId) {
  if (!uid || uid === cipasState.me.uid) return;
  try {
    await addDoc(collection(db, "notifications"), {
      to: uid,
      userId: uid,
      recipientId: uid,
      from: cipasState.me.uid,
      senderId: cipasState.me.uid,
      type,
      message,
      text: message,
      cipaId,
      groupId: null,
      read: false,
      createdAt: serverTimestamp(),
      timestamp: serverTimestamp(),
    });
  } catch (error) {
    console.warn("No se pudo enviar la notificación de la CIPAS:", error);
  }
}

// ---------- Carga y tiempo real ----------
export async function loadMyProfile() {
  const snap = await getDoc(doc(db, "users", cipasState.me.uid));
  const data = snap.exists() ? snap.data() : {};
  cipasState.profile = {
    name: data.profile?.name?.trim() || data.username || "Estudiante",
    career: String(data.profile?.career || data.career || "").trim(),
  };
  cipasState.isTutor = data.tutorVerified === true;
}

export async function getCareerUsers() {
  if (cipasState.careerUsers) return cipasState.careerUsers;
  const snap = await getDocs(
    query(collection(db, "users"), where("profile.career", "==", cipasState.profile.career)),
  );
  cipasState.careerUsers = snap.docs
    .filter((userDoc) => userDoc.id !== cipasState.me.uid)
    .map((userDoc) => {
      const data = userDoc.data();
      return {
        uid: userDoc.id,
        name: data.profile?.name?.trim() || data.username || "Estudiante",
        username: data.username || "",
      };
    });
  return cipasState.careerUsers;
}

// Solo se escuchan las CIPAS de la carrera del estudiante.
export function subscribeCipas() {
  cipasState.unsubscribeCipas?.();
  cipasState.unsubscribeCipas = null;
  cipasState.cipas = [];
  if (!cipasState.isTutor && !cipasState.profile?.career) {
    $("cipasList")?.replaceChildren();
    return;
  }
  cipasState.unsubscribeCipas = onSnapshot(
    cipasState.isTutor
      ? query(collection(db, "cipas"))
      : query(collection(db, "cipas"), where("career", "==", cipasState.profile.career)),
    (snap) => {
      cipasState.cipas = snap.docs
        .map((item) => ({ id: item.id, ...item.data() }))
        .sort((a, b) => ms(b.createdAt) - ms(a.createdAt));
      renderList();
    },
    (error) => setStatus(`No se pudieron cargar las CIPAS: ${error.message}`, true),
  );
}
