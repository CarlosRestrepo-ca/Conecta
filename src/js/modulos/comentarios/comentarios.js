// Comentarios con menciones, respuestas y eliminación.
import { icono } from "../../interfaz/iconos.js";
import { crearAvatar } from "../../nucleo/avatar.js";
import { fechaCompleta, fechaCorta } from "../../nucleo/fechas.js";
import {
  addDoc,
  auth,
  collection,
  db,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
  writeBatch,
} from "../../nucleo/supabase/index.js";

const MAX_MENTION_RESULTS = 6;
const USERS_TTL_MS = 60000;
const BATCH_LIMIT = 400;
const VISIBLE_THREADS = 2;
let usersCache = { at: 0, list: null };
const norm = (value) =>
  String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
function el(tag, className = "", text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function currentUser() {
  return auth.currentUser || window.currentUser || null;
}

// Lista de personas (nombre y usuario) para sugerir menciones; se reutiliza un minuto.
async function loadUsers() {
  if (usersCache.list && Date.now() - usersCache.at < USERS_TTL_MS) return usersCache.list;
  const snap = await getDocs(collection(db, "users"));
  const list = snap.docs
    .map((userDoc) => {
      const data = userDoc.data();
      const profile = data.profile || {};
      return {
        uid: userDoc.id,
        name: String(profile.name || data.name || data.username || "").trim(),
        username: String(data.username || "").trim(),
      };
    })
    .filter((user) => user.name);
  usersCache = { at: Date.now(), list };
  return list;
}

// Convierte el texto en nodos, resaltando únicamente las menciones guardadas del comentario.
function renderTextWithMentions(text, mentions = []) {
  const fragment = document.createDocumentFragment();
  const list = mentions.filter((mention) => mention?.name);
  if (!list.length) {
    fragment.append(text);
    return fragment;
  }
  const byName = new Map(list.map((mention) => [norm(mention.name), mention]));
  const pattern = new RegExp(
    [...list]
      .sort((a, b) => b.name.length - a.name.length)
      .map((mention) => "@" + escapeRegExp(mention.name))
      .join("|"),
    "gi",
  );
  let last = 0;
  for (const match of text.matchAll(pattern)) {
    if (match.index > last) fragment.append(text.slice(last, match.index));
    const mention = byName.get(norm(match[0].slice(1)));
    const span = el("span", "cs-mention", match[0]);
    if (mention?.uid) span.dataset.profileUserId = mention.uid;
    if (mention && window.isTutorVerifiedName?.(mention.name) && window.createTutorBadge)
      span.append(window.createTutorBadge());
    fragment.append(span);
    last = match.index + match[0].length;
  }
  if (last < text.length) fragment.append(text.slice(last));
  return fragment;
}

// Crea notificaciones en tiempo real (colección notifications) para menciones y respuestas.
// Quien recibe una mención no recibe además la notificación de respuesta.
async function notifyRecipients({
  postId,
  commentId,
  parentId,
  parentAuthorId,
  mentions,
  authorId,
  authorName,
  text,
}) {
  const snippet = text.length > 80 ? `${text.slice(0, 80)}…` : text;
  const targets = new Map();
  mentions.forEach((mention) => {
    targets.set(mention.uid, {
      type: "mention",
      message: `${authorName} te mencionó en una publicación: "${snippet}"`,
    });
  });
  if (parentAuthorId && parentAuthorId !== authorId && !targets.has(parentAuthorId)) {
    targets.set(parentAuthorId, {
      type: "reply",
      message: `${authorName} respondió a tu comentario: "${snippet}"`,
    });
  }
  await Promise.allSettled(
    [...targets].map(([uid, info]) =>
      addDoc(collection(db, "notifications"), {
        to: uid,
        userId: uid,
        recipientId: uid,
        from: authorId,
        senderId: authorId,
        type: info.type,
        message: info.message,
        text: info.message,
        postId,
        commentId,
        parentCommentId: parentId || null,
        read: false,
        createdAt: serverTimestamp(),
        timestamp: serverTimestamp(),
      }),
    ),
  );
}

// Formulario de comentario o respuesta con sugerencias de @menciones.
function createComposer({ postId, placeholder, replyTo = null, onSent, onCancel = null }) {
  const form = el("form", "comment-form cs-composer");
  const wrap = el("div", "cs-input-wrap");
  const input = el("input", "comment-input");
  input.type = "text";
  input.maxLength = 500;
  input.autocomplete = "off";
  input.placeholder = placeholder;
  input.setAttribute("aria-label", placeholder);
  const menu = el("div", "cs-mention-menu");
  menu.setAttribute("role", "listbox");
  menu.hidden = true;
  wrap.append(input, menu);

  const submit = el("button", "comment-submit-btn");
  submit.type = "submit";
  submit.innerHTML = icono("enviar");
  submit.title = replyTo ? "Responder" : "Enviar";
  submit.setAttribute("aria-label", submit.title);
  const me = currentUser();
  if (me) form.append(crearAvatar(me.uid, me.displayName || ""));
  form.append(wrap);
  if (onCancel) {
    const cancel = el("button", "cs-cancel-btn", "Cancelar");
    cancel.type = "button";
    cancel.addEventListener("click", onCancel);
    form.append(cancel);
  }
  form.append(submit);

  const pending = new Map(); // uid -> { uid, name }
  let trigger = null;
  let results = [];
  let activeIndex = 0;
  let searchId = 0;

  function closeMenu() {
    menu.hidden = true;
    menu.replaceChildren();
    trigger = null;
    results = [];
  }

  function renderMenu() {
    menu.replaceChildren();
    results.forEach((user, index) => {
      const option = el("button", "cs-mention-option" + (index === activeIndex ? " is-active" : ""));
      option.type = "button";
      option.setAttribute("role", "option");
      const strong = el("strong", "", user.name);
      option.append(strong);
      if (window.isTutorVerifiedName?.(user.name) && window.createTutorBadge)
        strong.append(window.createTutorBadge());
      if (user.username) option.append(el("span", "", `@${user.username}`));
      option.addEventListener("mousedown", (event) => {
        event.preventDefault();
        pickUser(user);
      });
      menu.append(option);
    });
    menu.hidden = results.length === 0;
  }

  // Detecta un @ activo justo antes del cursor y busca personas que coincidan.
  async function updateMentions() {
    const caret = input.selectionStart ?? input.value.length;
    const before = input.value.slice(0, caret);
    const match = before.match(/(^|\s)@([^@\n]{0,40})$/);
    if (!match) return closeMenu();
    trigger = { start: before.length - match[2].length - 1, end: caret };
    const id = ++searchId;
    const term = norm(match[2]);
    let users;
    try {
      users = await loadUsers();
    } catch {
      return closeMenu();
    }
    if (id !== searchId) return;
    const me = currentUser()?.uid;
    results = users
      .filter(
        (user) =>
          user.uid !== me && (!term || norm(user.name).includes(term) || norm(user.username).includes(term)),
      )
      .slice(0, MAX_MENTION_RESULTS);
    activeIndex = 0;
    renderMenu();
  }

  function pickUser(user) {
    if (!trigger) return;
    const before = input.value.slice(0, trigger.start);
    const after = input.value.slice(trigger.end).replace(/^ /, "");
    const insert = `@${user.name} `;
    input.value = before + insert + after;
    const position = before.length + insert.length;
    input.setSelectionRange(position, position);
    pending.set(user.uid, { uid: user.uid, name: user.name });
    closeMenu();
    input.focus();
  }

  input.addEventListener("input", updateMentions);
  input.addEventListener("click", updateMentions);
  input.addEventListener("keyup", (event) => {
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") updateMentions();
  });
  input.addEventListener("blur", () => setTimeout(closeMenu, 150));
  input.addEventListener("keydown", (event) => {
    if (!menu.hidden && results.length) {
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        const step = event.key === "ArrowDown" ? 1 : -1;
        activeIndex = (activeIndex + step + results.length) % results.length;
        renderMenu();
        return;
      }
      if (event.key === "Enter" || event.key === "Tab") {
        event.preventDefault();
        pickUser(results[activeIndex]);
        return;
      }
      if (event.key === "Escape") {
        event.preventDefault();
        closeMenu();
        return;
      }
    }
    if (event.key === "Escape" && onCancel) onCancel();
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const user = currentUser();
    if (!user) return alert("Inicia sesión para comentar.");
    const text = input.value.trim();
    if (!text) return;
    submit.disabled = true;
    try {
      const userDoc = await getDoc(doc(db, "users", user.uid));
      if (!userDoc.exists()) throw new Error("Usuario no encontrado.");
      const userData = userDoc.data();
      const authorName = userData.profile?.name || userData.username || "Usuario";
      // Solo se conservan las menciones cuyo @Nombre sigue presente en el texto.
      const mentions = [...pending.values()].filter(
        (mention) => mention.uid !== user.uid && text.includes(`@${mention.name}`),
      );
      const commentData = {
        authorId: user.uid,
        authorName,
        text,
        timestamp: serverTimestamp(),
        mentions: mentions.map(({ uid, name }) => ({ uid, name })),
        mentionUids: mentions.map((mention) => mention.uid),
      };
      if (replyTo) {
        commentData.parentCommentId = replyTo.id;
        commentData.parentCommentAuthorId = replyTo.authorId;
        commentData.parentCommentAuthorName = replyTo.authorName;
      }
      const ref = await addDoc(collection(db, "posts", postId, "comments"), commentData);
      await notifyRecipients({
        postId,
        commentId: ref.id,
        parentId: replyTo?.id,
        parentAuthorId: replyTo?.authorId,
        mentions,
        authorId: user.uid,
        authorName,
        text,
      });
      input.value = "";
      pending.clear();
      closeMenu();
      onSent?.();
    } catch (error) {
      alert("Error al comentar: " + error.message);
    } finally {
      submit.disabled = false;
    }
  });

  return { form, input };
}

// Agrupa los comentarios por padre y devuelve el árbol ya ordenado para renderizar.
function renderTree(items, ctx) {
  const ids = new Set(items.map((item) => item.id));
  const childrenOf = new Map();
  items.forEach((item) => {
    const parent =
      item.data.parentCommentId && ids.has(item.data.parentCommentId) ? item.data.parentCommentId : "";
    if (!childrenOf.has(parent)) childrenOf.set(parent, []);
    childrenOf.get(parent).push(item);
  });
  const fragment = document.createDocumentFragment();
  const visit = (item, container) => {
    const thread = el("div", "cs-thread");
    thread.append(buildCommentElement(item, ctx));
    const replies = childrenOf.get(item.id) || [];
    if (replies.length) {
      const box = el("div", "cs-replies");
      replies.forEach((reply) => visit(reply, box));
      thread.append(box);
    }
    container.append(thread);
  };
  (childrenOf.get("") || []).forEach((item) => visit(item, fragment));
  return fragment;
}

function buildCommentElement(item, ctx) {
  const comment = item.data;
  const node = el("div", "comment cs-comment" + (comment.parentCommentId ? " comment-reply" : ""));
  node.dataset.commentId = item.id;

  const bubble = el("div", "cs-burbuja");
  if (comment.parentCommentId) {
    const label = el("small", "comment-reply-label");
    label.append("↳ Respuesta a ");
    const target = el("span", "", comment.parentCommentAuthorName || "este comentario");
    if (comment.parentCommentAuthorId) target.dataset.profileUserId = comment.parentCommentAuthorId;
    label.append(target);
    bubble.append(label);
  }

  const author = el("div", "comment-author");
  author.tabIndex = 0;
  author.dataset.profileUserId = comment.authorId || "";
  author.addEventListener("click", () => ctx.deps.showUserInfo?.(comment.authorId));
  if (ctx.deps.renderDisplayName) ctx.deps.renderDisplayName(author, comment.authorName);
  else author.textContent = comment.authorName || "Desconocido";

  const text = el("div", "comment-text");
  text.append(renderTextWithMentions(comment.text || "", comment.mentions || []));
  text.addEventListener("click", (event) => {
    const mention = event.target.closest(".cs-mention");
    if (mention?.dataset.profileUserId) ctx.deps.showUserInfo?.(mention.dataset.profileUserId);
  });

  const actions = el("div", "cs-comment-actions");
  const date = comment.timestamp?.toDate?.();
  if (date) {
    const time = el("time", "", fechaCorta(date));
    time.dataset.noTranslate = "";
    time.title = fechaCompleta(date);
    actions.append(time);
  }
  const replyBtn = el("button", "comment-reply-action", "Responder");
  replyBtn.type = "button";
  const replyBox = el("div", "cs-reply-box");
  replyBox.hidden = true;
  replyBtn.addEventListener("click", (event) => {
    event.stopPropagation();
    if (!replyBox.childElementCount) {
      const composer = createComposer({
        postId: ctx.postId,
        placeholder: `Responde a ${comment.authorName || "este comentario"}…`,
        replyTo: { id: item.id, authorId: comment.authorId, authorName: comment.authorName || "Usuario" },
        onSent: () => ctx.reload(true),
        onCancel: () => {
          replyBox.hidden = true;
        },
      });
      replyBox.append(composer.form);
    }
    replyBox.hidden = !replyBox.hidden;
    if (!replyBox.hidden) replyBox.querySelector("input")?.focus();
  });
  actions.append(replyBtn);

  if (currentUser()?.uid === comment.authorId) {
    const deleteBtn = el("button", "cs-delete-btn", "Eliminar");
    deleteBtn.type = "button";
    deleteBtn.title = "Eliminar comentario y sus respuestas";
    deleteBtn.setAttribute("aria-label", "Eliminar comentario");
    deleteBtn.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      ctx.onDelete(item.id);
    });
    actions.append(deleteBtn);
  }

  bubble.append(author, text);
  const avatar = crearAvatar(comment.authorId, comment.authorName);
  avatar.dataset.profileUserId = comment.authorId || "";
  avatar.addEventListener("click", () => ctx.deps.showUserInfo?.(comment.authorId));
  const body = el("div", "cs-cuerpo");
  body.append(bubble, actions, replyBox);
  node.append(avatar, body);
  return node;
}

// Devuelve el id del comentario y de todas sus respuestas (en cualquier nivel).
function collectBranch(rootId, docs) {
  const childrenOf = new Map();
  docs.forEach((item) => {
    const parent = item.data.parentCommentId;
    if (!parent) return;
    if (!childrenOf.has(parent)) childrenOf.set(parent, []);
    childrenOf.get(parent).push(item.id);
  });
  const branch = [rootId];
  const seen = new Set(branch);
  for (let index = 0; index < branch.length; index++) {
    (childrenOf.get(branch[index]) || []).forEach((childId) => {
      if (!seen.has(childId)) {
        seen.add(childId);
        branch.push(childId);
      }
    });
  }
  return branch;
}

export function renderCommentsSystem(postDiv, postId, reactionsArea, deps = {}) {
  const section = el("div", "comments-section");
  let items = [];
  let expanded = false;

  const commentsRef = () => collection(db, "posts", postId, "comments");

  // Al principio se ven los últimos comentarios; el resto se abre con un botón.
  function render() {
    const tree = renderTree(items, ctx);
    const threads = [...tree.children];
    const hidden = expanded ? 0 : Math.max(0, threads.length - VISIBLE_THREADS);
    threads.slice(0, hidden).forEach((thread) => thread.remove());
    section.replaceChildren(tree);
    if (hidden) {
      const more = el("button", "cs-ver-todos", `Ver los ${items.length} comentarios`);
      more.type = "button";
      more.addEventListener("click", toggle);
      section.prepend(more);
    }
  }

  function toggle() {
    expanded = !expanded;
    render();
  }

  async function loadComments(expand = false) {
    if (expand === true) expanded = true;
    try {
      const snap = await getDocs(query(commentsRef(), orderBy("timestamp", "asc")));
      items = snap.docs.map((docSnap) => ({ id: docSnap.id, data: docSnap.data() }));
      deps.onCount?.(items.length);
      render();
    } catch {
      section.textContent = "No se pudieron cargar los comentarios.";
    }
  }

  // Elimina el comentario y todas sus respuestas, leyendo el estado actual de la base de datos.
  async function deleteComment(commentId) {
    try {
      const snap = await getDocs(commentsRef());
      const docs = snap.docs.map((docSnap) => ({ id: docSnap.id, data: docSnap.data() }));
      const branch = collectBranch(commentId, docs);
      const replies = branch.length - 1;
      const message =
        replies > 0
          ? `¿Eliminar este comentario y sus ${replies} respuesta(s)?`
          : "¿Eliminar este comentario?";
      if (!confirm(message)) return;
      for (let start = 0; start < branch.length; start += BATCH_LIMIT) {
        const batch = writeBatch(db);
        branch.slice(start, start + BATCH_LIMIT).forEach((id) => {
          batch.delete(doc(db, "posts", postId, "comments", id));
        });
        await batch.commit();
      }
      loadComments();
    } catch {
      alert("Error eliminando comentario.");
    }
  }

  const ctx = {
    postId,
    deps,
    reload: loadComments,
    onDelete: deleteComment,
  };

  const composer = createComposer({
    postId,
    placeholder: "Escribe un comentario",
    onSent: () => loadComments(),
  });

  postDiv.append(reactionsArea, section, composer.form);
  loadComments();
  return { focus: () => composer.input.focus(), toggle };
}
