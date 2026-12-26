// cipas.js — "Grupos de CIPAS": grupos de CIPAS obligatorios por carrera (mínimo 3, máximo 5 integrantes).
// Cada CIPAS tiene un chat propio (campusGroups) visible solo para sus integrantes.
// El chat admite texto, fotos (comprimidas) y notas de voz (MediaRecorder), guardadas en el propio mensaje.
import { getApp } from "./supabase-client.js";
import { getAuth, onAuthStateChanged } from "./supabase-client.js";
import {
  addDoc, collection, deleteDoc, doc, getDoc, getDocs, getDatabase, limit, onSnapshot, orderBy, query,
  runTransaction, serverTimestamp, setDoc, where,
} from "./supabase-client.js";

const MIN_MEMBERS = 3;
const MAX_MEMBERS = 5;
const MAX_MESSAGE_LENGTH = 2000;
const MAX_PHOTO_BYTES = 8 * 1024 * 1024;   // tamaño original permitido de la foto
const MAX_IMAGE_SIDE = 1280;               // lado mayor tras comprimir
const MAX_IMAGE_DATA_LENGTH = 900000;      // el documento de Supabase admite ~1 MiB
const MAX_AUDIO_SECONDS = 60;
const MAX_AUDIO_BYTES = 600000;

const auth = getAuth(getApp());
const db = getDatabase(getApp());
const $ = (id) => document.getElementById(id);

let me = null;            // { uid }
let profile = null;       // { name, career }
let cipas = [];
let unsubscribeCipas = null;
let careerUsers = null;   // estudiantes de la misma carrera (caché por sesión)
let managingId = null;    // CIPAS cuya gestión está abierta
const searchValues = new Map();
let chatUnsubscribe = null;
let chatCipaId = null;
let chatId = null;
let isTutor = false;          // tutor verificado: solo ve CIPAS e integrantes
let viewingMembersId = null;  // CIPAS cuya lista de integrantes está desplegada (vista de tutor)
let unsubscribeShortcuts = null; // CIPAS en los que el usuario es integrante (accesos en Mensajes)
let pendingImage = null;  // { dataUrl } foto preparada para enviar
let recorder = null;      // grabación de nota de voz en curso
const ui = {};            // referencias a los elementos del chat

// ---------- Utilidades ----------
const ms = (value) => value?.toMillis?.() || 0;

function el(tag, className = "", text = "") {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

function button(text, className, onClick, disabled = false) {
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

function setStatus(text, isError = false) {
  const status = $("cipasStatus");
  if (!status) return;
  status.textContent = text;
  status.classList.toggle("is-error", isError);
}

function setChatNotice(text, isError = false) {
  if (!ui.notice) return;
  ui.notice.textContent = text;
  ui.notice.hidden = !text;
  ui.notice.classList.toggle("is-error", isError);
}

function scrollChatToEnd() {
  const box = ui.messages;
  if (box) box.scrollTop = box.scrollHeight;
}

function formatTime(totalSeconds) {
  return `${Math.floor(totalSeconds / 60)}:${String(totalSeconds % 60).padStart(2, "0")}`;
}

function statusFor(count) {
  if (count >= MAX_MEMBERS) return { kind: "full", text: "Completo" };
  if (count >= MIN_MEMBERS) return { kind: "ready", text: "Mínimo alcanzado" };
  return { kind: "pending", text: `Faltan ${MIN_MEMBERS - count} para el mínimo` };
}

function memberNamesOf(cipaItem) {
  return Object.values(cipaItem.memberNames || {}).filter(Boolean);
}

function assertCreator(data) {
  if (data.createdBy !== me.uid) throw new Error("Solo la persona creadora puede gestionar integrantes.");
}

// Ejecuta un cambio sobre la CIPAS y su chat en una sola transacción.
// `mutate` recibe los datos actuales y devuelve { cipaItem, chat } o null si no hay cambios.
async function mutateCipa(cipaId, mutate) {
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

async function notify(uid, type, message, cipaId) {
  if (!uid || uid === me.uid) return;
  try {
    await addDoc(collection(db, "notifications"), {
      to: uid, userId: uid, recipientId: uid, from: me.uid, senderId: me.uid,
      type, message, text: message, cipaId, groupId: null,
      read: false, createdAt: serverTimestamp(), timestamp: serverTimestamp(),
    });
  } catch (error) {
    console.warn("No se pudo enviar la notificación de la CIPAS:", error);
  }
}

// ---------- Carga y tiempo real ----------
async function loadMyProfile() {
  const snap = await getDoc(doc(db, "users", me.uid));
  const data = snap.exists() ? snap.data() : {};
  profile = {
    name: data.profile?.name?.trim() || data.username || "Estudiante",
    career: String(data.profile?.career || data.career || "").trim(),
  };
  isTutor = data.tutorVerified === true;
}

async function getCareerUsers() {
  if (careerUsers) return careerUsers;
  const snap = await getDocs(query(collection(db, "users"), where("profile.career", "==", profile.career)));
  careerUsers = snap.docs
    .filter((userDoc) => userDoc.id !== me.uid)
    .map((userDoc) => {
      const data = userDoc.data();
      return {
        uid: userDoc.id,
        name: data.profile?.name?.trim() || data.username || "Estudiante",
        username: data.username || "",
      };
    });
  return careerUsers;
}

// Solo se escuchan las CIPAS de la carrera del estudiante.
function subscribeCipas() {
  unsubscribeCipas?.();
  unsubscribeCipas = null;
  cipas = [];
  if (!isTutor && !profile?.career) {
    $("cipasList")?.replaceChildren();
    return;
  }
  unsubscribeCipas = onSnapshot(
    isTutor
      ? query(collection(db, "cipas"))
      : query(collection(db, "cipas"), where("career", "==", profile.career)),
    (snap) => {
      cipas = snap.docs
        .map((item) => ({ id: item.id, ...item.data() }))
        .sort((a, b) => ms(b.createdAt) - ms(a.createdAt));
      renderList();
    },
    (error) => setStatus(`No se pudieron cargar las CIPAS: ${error.message}`, true)
  );
}

function updateCreateForm() {
  const form = $("cipaForm");
  if (isTutor) {
    if (form) form.hidden = true;
    setStatus("Vista de tutor: puedes ver las CIPAS creadas y la lista de sus integrantes.");
    return;
  }
  if (form) form.hidden = false;
  const hasCareer = Boolean(profile?.career);
  form?.querySelectorAll("input, button").forEach((control) => { control.disabled = !hasCareer; });
  if (!hasCareer) setStatus("Completa tu carrera en Perfil para crear y ver las CIPAS de tu carrera.", true);
}

async function ensureReady() {
  if (!me) return setStatus("Inicia sesión para ver las CIPAS.", true);
  try {
    careerUsers = null;
    await loadMyProfile();
  } catch (error) {
    return setStatus(`No se pudo leer tu perfil: ${error.message}`, true);
  }
  updateCreateForm();
  subscribeCipas();
}

function openCipas() {
  $("cipasBody").hidden = false;
  $("cipasToggle").setAttribute("aria-expanded", "true");
  ensureReady();
}

function closeCipas() {
  unsubscribeCipas?.();
  unsubscribeCipas = null;
  closeChat();
  cipas = [];
  managingId = null;
  const body = $("cipasBody");
  if (body) body.hidden = true;
  $("cipasToggle")?.setAttribute("aria-expanded", "false");
  $("cipasList")?.replaceChildren();
  setStatus("");
}

// ---------- Render de la lista ----------
function renderList() {
  const list = $("cipasList");
  if (!list) return;
  if (managingId && !cipas.some((cipaItem) => cipaItem.id === managingId)) managingId = null;
  list.replaceChildren();
  if (!cipas.length) {
    list.append(el("p", "cipas-empty", isTutor ? "Aún no hay CIPAS creadas." : (profile?.career ? "Aún no hay CIPAS en tu carrera. ¡Crea la primera!" : "")));
    return;
  }
  cipas.forEach((cipaItem) => list.appendChild(renderCard(cipaItem)));
}

function renderCard(cipaItem) {
  const members = cipaItem.memberIds || [];
  const requests = cipaItem.requestIds || [];
  const count = members.length;
  const isMember = members.includes(me.uid);
  const isCreator = cipaItem.createdBy === me.uid;
  const isFull = count >= MAX_MEMBERS;
  const status = statusFor(count);

  const card = el("article", `cipaui-card${isMember ? " is-member" : ""}`);
  card.dataset.cipaId = cipaItem.id;

  const head = el("div", "cipaui-card-head");
  head.append(el("h3", "cipaui-name", cipaItem.name || "CIPAS"), el("span", `cipaui-chip cipaui-chip-${status.kind}`, status.text));

  const meta = el("p", "cipaui-meta", `${cipaItem.career} · Creada por ${cipaItem.createdByName || "un estudiante"}`);

  const countRow = el("div", "cipaui-count");
  countRow.append(
    el("strong", "", `${count} / ${MAX_MEMBERS} integrantes`),
    el("small", "", `Mínimo ${MIN_MEMBERS} · máximo ${MAX_MEMBERS}`)
  );
  const bar = el("div", "cipaui-progress");
  bar.setAttribute("role", "progressbar");
  bar.setAttribute("aria-valuemin", "0");
  bar.setAttribute("aria-valuemax", String(MAX_MEMBERS));
  bar.setAttribute("aria-valuenow", String(count));
  const fill = el("span");
  fill.style.width = `${(Math.min(count, MAX_MEMBERS) / MAX_MEMBERS) * 100}%`;
  bar.append(fill);

  card.append(head, meta, countRow, bar);

  // Tutores verificados: solo ven la lista de integrantes, sin unirse ni gestionar.
  if (isTutor) {
    card.append(button(
      viewingMembersId === cipaItem.id ? "Ocultar integrantes" : "Ver integrantes",
      "cipaui-btn cipaui-btn-primary",
      () => {
        viewingMembersId = viewingMembersId === cipaItem.id ? null : cipaItem.id;
        renderList();
      }
    ));
    if (viewingMembersId === cipaItem.id) card.append(renderMembersList(cipaItem));
    return card;
  }

  if (isCreator && requests.length) {
    card.append(el("span", "cipaui-chip cipaui-chip-request", `${requests.length} solicitud${requests.length === 1 ? "" : "es"} pendiente${requests.length === 1 ? "" : "s"}`));
  }
  if (isMember) {
    const names = memberNamesOf(cipaItem);
    if (names.length) card.append(el("p", "cipaui-members", `Integrantes: ${names.join(", ")}`));
  }

  const actions = el("div", "cipaui-actions");
  if (isMember) {
    actions.append(button("Abrir chat", "cipaui-btn cipaui-btn-primary", () => openChat(cipaItem.id)));
    if (isCreator) {
      actions.append(button(managingId === cipaItem.id ? "Cerrar gestión" : "Gestionar CIPAS", "cipaui-btn", () => {
        managingId = managingId === cipaItem.id ? null : cipaItem.id;
        renderList();
      }));
      actions.append(button("Eliminar CIPAS", "cipaui-btn cipaui-btn-danger", () => deleteCipa(cipaItem)));
    } else {
      actions.append(button("Abandonar CIPAS", "cipaui-btn cipaui-btn-danger", () => leaveCipa(cipaItem)));
    }
  } else if (isFull) {
    actions.append(button("Cupo completo", "cipaui-btn", () => {}, true));
  } else if (requests.includes(me.uid)) {
    actions.append(button("Solicitud enviada", "cipaui-btn", () => {}, true));
  } else {
    actions.append(button("Enviar solicitud para unirse", "cipaui-btn cipaui-btn-primary", () => requestJoin(cipaItem)));
  }
  card.append(actions);

  if (isCreator && managingId === cipaItem.id) card.append(renderManage(cipaItem));
  return card;
}

// Lista ordenada alfabéticamente con los nombres de los integrantes (vista de tutor).
function renderMembersList(cipaItem) {
  const names = memberNamesOf(cipaItem).sort((a, b) => a.localeCompare(b, "es"));
  const box = el("div", "cipaui-members-view");
  box.append(el("h4", "cipaui-subtitle", `Integrantes (${names.length} / ${MAX_MEMBERS})`));
  if (!names.length) {
    box.append(el("p", "cipaui-muted", "Esta CIPAS aún no tiene integrantes."));
    return box;
  }
  const list = el("ol", "cipaui-members-ol");
  names.forEach((name) => list.append(el("li", "", name)));
  box.append(list);
  return box;
}

function renderManage(cipaItem) {
  const count = (cipaItem.memberIds || []).length;
  const requests = cipaItem.requestIds || [];
  const full = count >= MAX_MEMBERS;
  const box = el("div", "cipaui-manage");

  box.append(
    el("h4", "cipaui-manage-title", "Gestionar integrantes"),
    el("p", "cipas-rule", `Requisito: mínimo ${MIN_MEMBERS} y máximo ${MAX_MEMBERS} integrantes. Ahora: ${count} / ${MAX_MEMBERS}.`)
  );
  if (full) box.append(el("p", "cipaui-warning", "La CIPAS está completa: no puedes añadir ni aceptar más integrantes."));

  box.append(el("h5", "cipaui-subtitle", `Solicitudes pendientes (${requests.length})`));
  if (!requests.length) box.append(el("p", "cipaui-muted", "No hay solicitudes pendientes."));
  requests.forEach((uid) => {
    const row = el("div", "cipaui-row");
    row.append(
      el("span", "cipaui-row-name", cipaItem.requestNames?.[uid] || "Estudiante"),
      button("Aceptar", "cipaui-btn cipaui-btn-primary", () => acceptRequest(cipaItem, uid), full),
      button("Rechazar", "cipaui-btn cipaui-btn-danger", () => rejectRequest(cipaItem, uid))
    );
    box.append(row);
  });

  box.append(el("h5", "cipaui-subtitle", "Añadir integrante por nombre"));
  const input = el("input", "cipaui-search");
  input.type = "search";
  input.placeholder = "Buscar estudiante de tu carrera";
  input.setAttribute("aria-label", "Buscar estudiante por nombre");
  input.value = searchValues.get(cipaItem.id) || "";
  const suggestions = el("div", "cipaui-suggestions");
  input.addEventListener("input", () => {
    searchValues.set(cipaItem.id, input.value);
    fillSuggestions(cipaItem, suggestions, input.value);
  });
  box.append(input, suggestions);
  if (input.value.trim()) fillSuggestions(cipaItem, suggestions, input.value);
  return box;
}

// Sugerencias en tiempo real: misma carrera, por nombre, y que aún no estén en la CIPAS.
async function fillSuggestions(cipaItem, container, rawTerm) {
  const term = rawTerm.trim().toLocaleLowerCase();
  container.replaceChildren();
  if (term.length < 2) return;
  try {
    const users = await getCareerUsers();
    const members = cipaItem.memberIds || [];
    const matches = users
      .filter((person) => !members.includes(person.uid)
        && `${person.name} ${person.username}`.toLocaleLowerCase().includes(term))
      .slice(0, 6);
    if (!matches.length) {
      container.append(el("p", "cipaui-muted", "No se encontraron estudiantes disponibles de tu carrera."));
      return;
    }
    matches.forEach((person) => {
      const row = el("div", "cipaui-row");
      row.append(
        el("span", "cipaui-row-name", person.name + (person.username ? ` · @${person.username}` : "")),
        button("Añadir", "cipaui-btn cipaui-btn-primary", () => addMember(cipaItem, person), members.length >= MAX_MEMBERS)
      );
      container.append(row);
    });
  } catch (error) {
    container.append(el("p", "cipaui-muted", `No se pudieron buscar estudiantes: ${error.message}`));
  }
}

// ---------- Acciones de membresía ----------
async function createCipa(name) {
  const cipaRef = doc(collection(db, "cipas"));
  const chatRef = doc(collection(db, "campusGroups"));
  await setDoc(chatRef, {
    name, career: profile.career, type: "cipas", cipaId: cipaRef.id,
    category: `CIPAS · ${profile.career}`, createdBy: me.uid, memberIds: [me.uid],
    createdAt: serverTimestamp(),
  });
  await setDoc(cipaRef, {
    name, career: profile.career, createdBy: me.uid, createdByName: profile.name,
    memberIds: [me.uid], memberNames: { [me.uid]: profile.name },
    requestIds: [], requestNames: {}, chatId: chatRef.id,
    minMembers: MIN_MEMBERS, maxMembers: MAX_MEMBERS, createdAt: serverTimestamp(),
  });
}

async function requestJoin(cipaItem) {
  try {
    let changed = false;
    await mutateCipa(cipaItem.id, (data) => {
      const members = data.memberIds || [];
      if (members.includes(me.uid)) throw new Error("Ya eres integrante de esta CIPAS.");
      if (members.length >= MAX_MEMBERS) throw new Error(`La CIPAS ya está completa (${MAX_MEMBERS} / ${MAX_MEMBERS}).`);
      const requests = data.requestIds || [];
      if (requests.includes(me.uid)) return null;
      changed = true;
      return {
        cipaItem: {
          requestIds: [...requests, me.uid],
          requestNames: { ...(data.requestNames || {}), [me.uid]: profile.name },
        },
      };
    });
    if (changed) {
      await notify(cipaItem.createdBy, "cipa_request", `${profile.name} quiere unirse a la CIPAS “${cipaItem.name}”.`, cipaItem.id);
      setStatus("Solicitud enviada. Espera a que la persona creadora la acepte.");
    } else {
      setStatus("Ya enviaste una solicitud para esta CIPAS.");
    }
  } catch (error) {
    setStatus(`No se pudo enviar la solicitud: ${error.message}`, true);
  }
}

async function acceptRequest(cipaItem, uid) {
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
      if (members.length >= MAX_MEMBERS) throw new Error(`La CIPAS ya tiene ${MAX_MEMBERS} integrantes; no puedes aceptar más.`);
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
    if (accepted) await notify(uid, "cipa_accepted", `Fuiste aceptado en la CIPAS “${cipaItem.name}”.`, cipaItem.id);
    setStatus("Solicitud gestionada.");
  } catch (error) {
    setStatus(`No se pudo aceptar la solicitud: ${error.message}`, true);
  }
}

async function rejectRequest(cipaItem, uid) {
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

async function addMember(cipaItem, person) {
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
    await notify(person.uid, "cipa_added", `${profile.name} te añadió a la CIPAS “${cipaItem.name}”.`, cipaItem.id);
    setStatus(`${person.name} fue añadido a la CIPAS.`);
  } catch (error) {
    setStatus(`No se pudo añadir al integrante: ${error.message}`, true);
  }
}

async function leaveCipa(cipaItem) {
  if (!confirm(`¿Abandonar la CIPAS “${cipaItem.name}”?`)) return;
  try {
    await mutateCipa(cipaItem.id, (data) => {
      if (data.createdBy === me.uid) throw new Error("La persona creadora no puede abandonar la CIPAS; elimínala si ya no se usará.");
      const members = data.memberIds || [];
      if (!members.includes(me.uid)) return null;
      const nextMembers = members.filter((id) => id !== me.uid);
      const memberNames = { ...(data.memberNames || {}) };
      delete memberNames[me.uid];
      return { cipaItem: { memberIds: nextMembers, memberNames }, chat: { memberIds: nextMembers } };
    });
    if (chatCipaId === cipaItem.id) closeChat();
    setStatus("Has abandonado la CIPAS.");
  } catch (error) {
    setStatus(`No se pudo abandonar la CIPAS: ${error.message}`, true);
  }
}

async function deleteCipa(cipaItem) {
  if (!confirm(`¿Eliminar la CIPAS “${cipaItem.name}” y su chat para todos?`)) return;
  try {
    if (cipaItem.chatId) {
      const messagesSnap = await getDocs(collection(db, "campusGroups", cipaItem.chatId, "messages"));
      await Promise.all(messagesSnap.docs.map((message) => deleteDoc(message.ref)));
      await deleteDoc(doc(db, "campusGroups", cipaItem.chatId));
    }
    await deleteDoc(doc(db, "cipas", cipaItem.id));
    if (chatCipaId === cipaItem.id) closeChat();
    if (managingId === cipaItem.id) managingId = null;
    setStatus("CIPAS eliminada.");
  } catch (error) {
    setStatus(`No se pudo eliminar la CIPAS: ${error.message}`, true);
  }
}

// ---------- Chat de la CIPAS (solo integrantes) ----------
// La estructura del chat se construye aquí para mantener una cabecera compacta, burbujas y barra de envío.
function buildChatShell() {
  const view = $("cipaChatView");
  if (!view) return;
  view.replaceChildren();
  view.className = "cipaui-chat-view";

  const header = el("header", "cipaui-chat-header");
  const back = el("button", "cipaui-chat-back", "‹");
  back.id = "cipaChatBack";
  back.type = "button";
  back.setAttribute("aria-label", "Volver a la lista de CIPAS");
  const avatar = el("span", "cipaui-chat-avatar", "🤝");
  avatar.setAttribute("aria-hidden", "true");
  const info = el("div", "cipaui-chat-info");
  ui.title = el("strong", "cipaui-chat-title");
  ui.title.id = "cipaChatTitle";
  ui.sub = el("small", "cipaui-chat-sub");
  ui.sub.id = "cipaChatSub";
  info.append(ui.title, ui.sub);
  header.append(back, avatar, info);

  ui.messages = el("div", "cipaui-chat-messages");
  ui.messages.id = "cipaChatMessages";
  ui.messages.setAttribute("aria-live", "polite");

  ui.notice = el("p", "cipaui-chat-notice");
  ui.notice.setAttribute("role", "status");
  ui.notice.hidden = true;

  ui.preview = el("div", "cipaui-chat-preview");
  ui.preview.hidden = true;

  ui.recording = el("div", "cipaui-chat-recording");
  ui.recording.hidden = true;
  const dot = el("span", "cipaui-chat-rec-dot");
  dot.setAttribute("aria-hidden", "true");
  ui.recText = el("span", "cipaui-chat-rec-text", "Grabando…");
  ui.recCancel = el("button", "cipaui-chat-rec-cancel", "Cancelar");
  ui.recCancel.type = "button";
  ui.recCancel.onclick = () => stopRecording(false);
  ui.recording.append(dot, ui.recText, ui.recCancel);

  const form = el("form", "cipaui-chat-composer");
  form.id = "cipaChatForm";
  form.autocomplete = "off";

  ui.photoInput = el("input", "cipaui-chat-file");
  ui.photoInput.type = "file";
  ui.photoInput.accept = "image/*";
  ui.photoInput.hidden = true;
  ui.photoInput.id = "cipaPhotoInput";

  ui.photoBtn = el("button", "cipaui-chat-icon-btn");
  ui.photoBtn.type = "button";
  ui.photoBtn.setAttribute("aria-label", "Adjuntar foto");
  ui.photoBtn.title = "Adjuntar foto";
  ui.photoBtn.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M9 3 7.2 5H4a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-3.2L15 3H9zm3 5a5 5 0 1 1 0 10 5 5 0 0 1 0-10zm0 2a3 3 0 1 0 0 6 3 3 0 0 0 0-6z"/></svg>';

  ui.input = el("input", "cipaui-chat-input");
  ui.input.id = "cipaChatInput";
  ui.input.type = "text";
  ui.input.maxLength = MAX_MESSAGE_LENGTH;
  ui.input.autocomplete = "off";
  ui.input.placeholder = "Escribe un mensaje…";
  ui.input.setAttribute("aria-label", "Escribe un mensaje");

  ui.micBtn = el("button", "cipaui-chat-icon-btn");
  ui.micBtn.type = "button";
  ui.micBtn.setAttribute("aria-label", "Grabar nota de voz");
  ui.micBtn.title = "Grabar nota de voz";
  ui.micBtn.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M12 15a3 3 0 0 0 3-3V6a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.92V21h2v-2.08A7 7 0 0 0 19 12h-2z"/></svg>';

  ui.sendBtn = el("button", "cipaui-chat-send");
  ui.sendBtn.type = "submit";
  ui.sendBtn.setAttribute("aria-label", "Enviar");
  ui.sendBtn.title = "Enviar";
  ui.sendBtn.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M3.4 20.4 21 12 3.4 3.6 3.3 10l12.5 2-12.5 2z"/></svg>';

  form.append(ui.photoBtn, ui.input, ui.micBtn, ui.sendBtn);
  view.append(header, ui.messages, ui.notice, ui.preview, ui.recording, ui.photoInput, form);

  back.addEventListener("click", closeChat);
  ui.photoBtn.addEventListener("click", () => ui.photoInput.click());
  ui.photoInput.addEventListener("change", () => {
    const file = ui.photoInput.files?.[0];
    ui.photoInput.value = "";
    handlePhotoPicked(file);
  });
  ui.micBtn.addEventListener("click", () => (recorder ? stopRecording(true) : startRecording()));
  form.addEventListener("submit", onChatSubmit);
}

function setChatWindowMode(on) {
  document.getElementById("cipasWindow")?.classList.toggle("is-chat-open", on);
}

function setChatBusy(busy) {
  if (ui.sendBtn) ui.sendBtn.disabled = busy;
  if (ui.photoBtn) ui.photoBtn.disabled = busy;
}

function renderMessages(snapshot) {
  const box = ui.messages;
  if (!box) return;
  box.replaceChildren();
  if (snapshot.empty) {
    box.append(el("p", "cipaui-chat-empty", "Aún no hay mensajes en esta CIPAS. ¡Escribe el primero!"));
    return;
  }
  let lastDay = "";
  snapshot.docs.forEach((item) => {
    const message = item.data();
    const date = message.createdAt?.toDate?.() ?? null;
    const day = date ? date.toLocaleDateString("es", { day: "numeric", month: "long" }) : "";
    if (day && day !== lastDay) {
      box.append(el("div", "cipaui-chat-day", day));
      lastDay = day;
    }
    box.append(renderBubble(message, date));
  });
  scrollChatToEnd();
}

function renderBubble(message, date) {
  const mine = message.uid === me?.uid;
  const row = el("div", `cipaui-chat-row ${mine ? "is-mine" : "is-other"}`);
  const bubble = el("div", "cipaui-bubble");
  if (!mine) bubble.append(el("span", "cipaui-bubble-author", message.senderName || "Estudiante"));
  if (message.image) bubble.append(renderImage(message.image));
  if (message.audio) bubble.append(renderAudio(message.audio, message.audioSeconds));
  if (message.text) bubble.append(el("p", "cipaui-bubble-text", message.text));
  const time = el("time", "cipaui-bubble-time", date ? date.toLocaleTimeString("es", { hour: "2-digit", minute: "2-digit" }) : "…");
  if (date) time.dateTime = date.toISOString();
  bubble.append(time);
  row.append(bubble);
  return row;
}

function renderImage(src) {
  const btn = el("button", "cipaui-bubble-media");
  btn.type = "button";
  btn.setAttribute("aria-label", "Ver foto en grande");
  const img = el("img");
  img.src = src;
  img.alt = "Foto enviada en el chat";
  img.loading = "lazy";
  img.onload = scrollChatToEnd;
  btn.append(img);
  btn.onclick = () => openLightbox(src);
  return btn;
}

function renderAudio(src, seconds) {
  const wrap = el("div", "cipaui-bubble-audio");
  if (seconds) wrap.append(el("small", "cipaui-bubble-audio-label", `Nota de voz · ${formatTime(seconds)}`));
  const audio = el("audio");
  audio.controls = true;
  audio.preload = "metadata";
  audio.src = src;
  audio.setAttribute("aria-label", "Nota de voz");
  wrap.append(audio);
  return wrap;
}

function openLightbox(src) {
  const overlay = el("div", "cipaui-lightbox");
  overlay.setAttribute("role", "dialog");
  overlay.setAttribute("aria-label", "Foto en grande");
  const img = el("img");
  img.src = src;
  img.alt = "Foto en grande";
  const close = el("button", "cipaui-lightbox-close", "✕");
  close.type = "button";
  close.setAttribute("aria-label", "Cerrar");
  const done = () => {
    overlay.remove();
    document.removeEventListener("keydown", onKey);
  };
  const onKey = (event) => { if (event.key === "Escape") done(); };
  overlay.addEventListener("click", (event) => {
    if (event.target === overlay || event.target === close) done();
  });
  document.addEventListener("keydown", onKey);
  overlay.append(close, img);
  document.body.append(overlay);
  close.focus();
}

// ---------- Fotos ----------
function compressImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      const scale = Math.min(1, MAX_IMAGE_SIDE / Math.max(img.width, img.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      const ctx = canvas.getContext("2d");
      if (!ctx) return reject(new Error("Tu navegador no puede procesar la imagen."));
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      let quality = 0.82;
      let dataUrl = canvas.toDataURL("image/jpeg", quality);
      while (dataUrl.length > MAX_IMAGE_DATA_LENGTH && quality > 0.4) {
        quality -= 0.1;
        dataUrl = canvas.toDataURL("image/jpeg", quality);
      }
      if (dataUrl.length > MAX_IMAGE_DATA_LENGTH) return reject(new Error("La foto es demasiado grande."));
      resolve(dataUrl);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("No se pudo leer la imagen."));
    };
    img.src = url;
  });
}

async function handlePhotoPicked(file) {
  if (!file) return;
  if (!file.type.startsWith("image/")) return setChatNotice("Selecciona un archivo de imagen.", true);
  if (file.size > MAX_PHOTO_BYTES) return setChatNotice("La foto supera 8 MB.", true);
  setChatNotice("Preparando foto…");
  try {
    pendingImage = { dataUrl: await compressImage(file) };
    setChatNotice("");
    renderPreview();
  } catch (error) {
    setChatNotice(error.message, true);
  }
}

function renderPreview() {
  const box = ui.preview;
  if (!box) return;
  box.replaceChildren();
  box.hidden = !pendingImage;
  if (!pendingImage) return;
  const img = el("img");
  img.src = pendingImage.dataUrl;
  img.alt = "Vista previa de la foto";
  const label = el("span", "cipaui-chat-preview-name", "Foto lista. Escribe un pie de foto o pulsa enviar.");
  const remove = el("button", "cipaui-chat-preview-remove", "Quitar");
  remove.type = "button";
  remove.onclick = () => {
    pendingImage = null;
    renderPreview();
  };
  box.append(img, label, remove);
}

// ---------- Notas de voz ----------
function pickAudioType() {
  if (!window.MediaRecorder?.isTypeSupported) return "";
  return ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"]
    .find((type) => MediaRecorder.isTypeSupported(type)) || "";
}

function readAsDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error("No se pudo leer el audio."));
    reader.readAsDataURL(blob);
  });
}

function setRecordingUi(on) {
  ui.recording.hidden = !on;
  ui.micBtn.classList.toggle("is-recording", on);
  ui.micBtn.setAttribute("aria-pressed", String(on));
  ui.micBtn.setAttribute("aria-label", on ? "Detener y enviar nota de voz" : "Grabar nota de voz");
  ui.input.disabled = on;
  ui.photoBtn.disabled = on;
}

async function startRecording() {
  if (!chatId) return;
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
    return setChatNotice("Tu navegador no permite grabar notas de voz.", true);
  }
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch (error) {
    const denied = error?.name === "NotAllowedError" || error?.name === "SecurityError";
    return setChatNotice(
      denied ? "Permiso de micrófono denegado. Actívalo en tu navegador para enviar notas de voz." : "No se pudo acceder al micrófono.",
      true
    );
  }
  // Si el chat se cerró mientras se pedía el permiso, se libera el micrófono.
  if (!chatId) {
    stream.getTracks().forEach((track) => track.stop());
    return;
  }
  let mediaRecorder;
  try {
    const type = pickAudioType();
    mediaRecorder = new MediaRecorder(stream, { audioBitsPerSecond: 24000, ...(type ? { mimeType: type } : {}) });
  } catch {
    stream.getTracks().forEach((track) => track.stop());
    return setChatNotice("No se pudo iniciar la grabación en este navegador.", true);
  }
  const state = {
    mediaRecorder, stream, chatId, chunks: [], startedAt: Date.now(), discard: false, timer: null, timeout: null,
  };
  mediaRecorder.ondataavailable = (event) => {
    if (event.data?.size) state.chunks.push(event.data);
  };
  mediaRecorder.onstop = () => finishRecording(state);
  recorder = state;
  setChatNotice("");
  setRecordingUi(true);
  const tick = () => { ui.recText.textContent = `Grabando ${formatTime(Math.floor((Date.now() - state.startedAt) / 1000))} · máx. ${formatTime(MAX_AUDIO_SECONDS)}`; };
  tick();
  state.timer = setInterval(tick, 250);
  state.timeout = setTimeout(() => stopRecording(true), MAX_AUDIO_SECONDS * 1000);
  mediaRecorder.start();
}

function stopRecording(send) {
  if (!recorder) return;
  recorder.discard = !send;
  if (recorder.mediaRecorder.state !== "inactive") recorder.mediaRecorder.stop();
  else finishRecording(recorder);
}

async function finishRecording(state) {
  if (recorder !== state) return;
  recorder = null;
  clearInterval(state.timer);
  clearTimeout(state.timeout);
  state.stream.getTracks().forEach((track) => track.stop());
  setRecordingUi(false);
  if (state.discard) return;
  const seconds = Math.max(1, Math.round((Date.now() - state.startedAt) / 1000));
  const blob = new Blob(state.chunks, { type: state.mediaRecorder.mimeType || "audio/webm" });
  if (!blob.size) return setChatNotice("No se captó audio. Inténtalo de nuevo.", true);
  if (blob.size > MAX_AUDIO_BYTES) return setChatNotice("La nota de voz es demasiado pesada. Grábala más corta.", true);
  setChatBusy(true);
  try {
    const dataUrl = await readAsDataUrl(blob);
    await sendToChat(state.chatId, { type: "audio", audio: dataUrl, audioSeconds: seconds });
    setChatNotice("");
  } catch (error) {
    setChatNotice(`No se pudo enviar la nota de voz: ${error.message}`, true);
  } finally {
    setChatBusy(false);
  }
}

// ---------- Envío ----------
async function sendToChat(currentChatId, payload) {
  if (!currentChatId || !me) throw new Error("El chat no está disponible.");
  await addDoc(collection(db, "campusGroups", currentChatId, "messages"), {
    uid: me.uid,
    senderName: profile?.name || "Estudiante",
    type: payload.type,
    text: payload.text || "",
    image: payload.image || "",
    audio: payload.audio || "",
    audioSeconds: payload.audioSeconds || 0,
    createdAt: serverTimestamp(),
  });
}

async function onChatSubmit(event) {
  event.preventDefault();
  if (!chatId || !me) return;
  const text = ui.input.value.trim();
  if (!text && !pendingImage) return;
  if (text.length > MAX_MESSAGE_LENGTH) return setChatNotice(`El mensaje puede tener máximo ${MAX_MESSAGE_LENGTH} caracteres.`, true);
  setChatBusy(true);
  try {
    if (pendingImage) {
      await sendToChat(chatId, { type: "image", image: pendingImage.dataUrl, text });
      pendingImage = null;
      renderPreview();
    } else {
      await sendToChat(chatId, { type: "text", text });
    }
    ui.input.value = "";
    setChatNotice("");
  } catch (error) {
    setChatNotice(`No se pudo enviar el mensaje: ${error.message}`, true);
  } finally {
    setChatBusy(false);
    ui.input.focus();
  }
}

async function openChat(cipaId) {
  if (!me) return setStatus("Inicia sesión para abrir el chat.", true);
  try {
    // Se vuelve a comprobar la membresía con datos frescos antes de mostrar mensajes.
    const snap = await getDoc(doc(db, "cipas", cipaId));
    if (!snap.exists()) return setStatus("La CIPAS ya no existe.", true);
    const data = snap.data();
    if (!(data.memberIds || []).includes(me.uid)) {
      return setStatus("Solo los integrantes pueden ver el chat de esta CIPAS.", true);
    }
    if (!data.chatId) return setStatus("Esta CIPAS aún no tiene chat.", true);

    closeChat();
    chatCipaId = cipaId;
    chatId = data.chatId;
    ui.title.textContent = data.name || "CIPAS";
    const count = (data.memberIds || []).length;
    ui.sub.textContent = `${count} integrante${count === 1 ? "" : "s"} · ${data.career || profile?.career || "Carrera"}`;
    $("cipasListView").hidden = true;
    $("cipaChatView").hidden = false;
    setChatWindowMode(true);
    chatUnsubscribe = onSnapshot(
      query(collection(db, "campusGroups", chatId, "messages"), orderBy("createdAt", "asc"), limit(200)),
      renderMessages,
      (error) => setChatNotice(`No se pudo cargar el chat: ${error.message}`, true)
    );
    setStatus("");
  } catch (error) {
    setStatus(`No se pudo abrir el chat: ${error.message}`, true);
  }
}

function closeChat() {
  chatUnsubscribe?.();
  chatUnsubscribe = null;
  stopRecording(false);
  pendingImage = null;
  chatCipaId = null;
  chatId = null;
  const chatView = $("cipaChatView");
  if (chatView) chatView.hidden = true;
  const listView = $("cipasListView");
  if (listView) listView.hidden = false;
  setChatWindowMode(false);
  if (ui.messages) ui.messages.replaceChildren();
  if (ui.input) ui.input.value = "";
  setChatNotice("");
  renderPreview();
}

// ---------- Accesos directos a las CIPAS en Mensajes ----------
function renderShortcuts(list) {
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
      el("small", "cipaui-shortcut-meta", `${(cipaItem.memberIds || []).length} integrantes · Chat`)
    );
    link.onclick = () => openCipaChatShortcut(cipaItem.id);
    box.append(link);
  });
}

function subscribeShortcuts() {
  unsubscribeShortcuts?.();
  unsubscribeShortcuts = null;
  if (!me) return renderShortcuts([]);
  unsubscribeShortcuts = onSnapshot(
    query(collection(db, "cipas"), where("memberIds", "array-contains", me.uid)),
    (snap) => renderShortcuts(snap.docs.map((item) => ({ id: item.id, ...item.data() }))),
    () => renderShortcuts([])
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

// ---------- Eventos ----------
buildChatShell();

$("cipasToggle")?.addEventListener("click", () => {
  if ($("cipasBody").hidden) openCipas();
  else closeCipas();
});

// Al cerrar "Grupos" se detienen los listeners para no consumir lecturas en segundo plano.
$("messagesGroupsPanel")?.addEventListener("toggle", (event) => {
  if (!event.target.open) closeCipas();
  // En móvil, con "Grupos" abierto se ocultan los chats de personas, CIPAS y la ventana de chat.
  $("messagesSection")?.classList.toggle("messages-groups-open", event.target.open);
});

$("cipaForm")?.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!me || !profile?.career) return setStatus("Completa tu carrera en Perfil para crear una CIPAS.", true);
  const name = $("cipaName").value.trim();
  if (name.length < 3) return setStatus("El nombre de la CIPAS debe tener entre 3 y 60 caracteres.", true);
  const submit = event.target.querySelector("button[type='submit']");
  if (submit) submit.disabled = true;
  try {
    await createCipa(name);
    event.target.reset();
    setStatus(`CIPAS “${name}” creada. Añade integrantes hasta llegar al mínimo de ${MIN_MEMBERS}.`);
  } catch (error) {
    setStatus(`No se pudo crear la CIPAS: ${error.message}`, true);
  } finally {
    if (submit) submit.disabled = false;
  }
});

onAuthStateChanged(auth, (user) => {
  me = user ? { uid: user.uid } : null;
  profile = null;
  careerUsers = null;
  if (!user) {
    closeCipas();
    unsubscribeShortcuts?.();
    unsubscribeShortcuts = null;
    renderShortcuts([]);
    return;
  }
  subscribeShortcuts();
  if (!$("cipasBody")?.hidden) ensureReady();
});
