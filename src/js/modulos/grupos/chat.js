// Chat grupal con archivos, audios y mensajes privados al tutor.
import { $ } from "../../nucleo/dom.js";
import { uploadMedia } from "../../nucleo/archivos.js";
import {
  addDoc,
  collection,
  db,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
} from "../../nucleo/supabase/index.js";
import {
  appendEmpty,
  communityState,
  createOlderButton,
  displayName,
  escapeText,
} from "../comunidad/comun.js";
import { findVerifiedTutorIds, groupColor } from "./personas.js";
import { bindGroupMessageGestures, closeGroupMessageMenu, createMoreButton } from "./menu-mensaje.js";
import { bindFilePicker, createFileCard, removeChatFiles, uploadChatFile } from "./adjuntos.js";
import { addLinkPreview, writeLinkedText } from "./enlaces.js";

export const groupChatState = {
  pendingFocusMessageId: "",
};

// Cada grupo guarda sus mensajes en una subcolección propia y mantiene una conversación colectiva independiente.
let unsubscribeGroupMessages = null;
export let activeGroupChatId = "";
let activeGroupRecorder = null;
let activeGroupMediaStream = null;
const GROUP_PAGE_SIZE = 150;
function stopGroupChat() {
  if (unsubscribeGroupMessages) unsubscribeGroupMessages();
  unsubscribeGroupMessages = null;
  activeGroupChatId = "";
}

export function closeGroupChat() {
  closeGroupMessageMenu();
  stopGroupChat();
  if (activeGroupRecorder && activeGroupRecorder.state !== "inactive") activeGroupRecorder.stop();
  activeGroupMediaStream?.getTracks().forEach((track) => track.stop());
  activeGroupRecorder = null;
  activeGroupMediaStream = null;
  if (activeGroupChatPanel) {
    const imagePreview = activeGroupChatPanel.querySelector(".group-chat-image-preview");
    const audioPreview = activeGroupChatPanel.querySelector(".group-chat-audio-preview");
    if (imagePreview?.src.startsWith("blob:")) URL.revokeObjectURL(imagePreview.src);
    if (audioPreview?.src.startsWith("blob:")) URL.revokeObjectURL(audioPreview.src);
    activeGroupChatPanel.querySelector(".group-chat-form")?.reset();
    imagePreview?.removeAttribute("src");
    imagePreview?.classList.add("hidden");
    audioPreview?.pause();
    audioPreview?.removeAttribute("src");
    audioPreview?.classList.add("hidden");
    activeGroupChatPanel.querySelector(".group-chat-clear-image")?.classList.add("hidden");
    activeGroupChatPanel.querySelector(".group-chat-clear-audio")?.classList.add("hidden");
    activeGroupChatPanel.querySelector(".group-chat-file-preview")?.classList.add("hidden");
    const status = activeGroupChatPanel.querySelector(".group-chat-media-status");
    if (status) status.textContent = "";
  }
  if (activeGroupChatPanel && activeGroupChatOrigin) {
    activeGroupChatOrigin.appendChild(activeGroupChatPanel);
    activeGroupChatPanel.classList.add("hidden");
  }
  activeGroupChatPanel = null;
  activeGroupChatOrigin = null;
  $("messagesSection")?.classList.remove("group-chat-open");
}

let activeGroupChatPanel = null;
let activeGroupChatOrigin = null;
const uploadGroupChatMedia = async (file, resourceType) =>
  (await uploadMedia(file, resourceType === "image" ? "image" : "audio")).secure_url;
export function openGroupChat(groupId, groupName, container) {
  closeGroupChat();
  const chat = container.querySelector(".group-chat-panel");
  if (!chat) return;
  activeGroupChatPanel = chat;
  activeGroupChatOrigin = container;
  chat.classList.remove("hidden");
  $("messagesSection")?.appendChild(chat);
  $("messagesSection")?.classList.add("group-chat-open");
  activeGroupChatId = groupId;
  const messages = chat.querySelector(".group-chat-messages");
  bindGroupMessageGestures(messages);
  const chatTitle = chat.querySelector(".group-chat-title");
  chatTitle.textContent = groupName;
  // Estado de privacidad del chat: tutores del grupo y respuesta privada activa (si el tutor responde a un estudiante).
  const groupPrivacy = { isTutor: false, tutorIds: [], target: null };
  let lastGroupSnapshot = null;
  // Datos de los mensajes renderizados y permisos, usados por el menú de mantener presionado.
  const renderedMessages = new Map();
  messages.messageMenu = {
    messages: renderedMessages,
    refOf: (id) => doc(db, "campusGroups", groupId, "messages", id),
    isOpen: () => activeGroupChatId === groupId,
    canModerate: () => groupPrivacy.isTutor,
  };
  // Un mensaje privado solo se muestra al remitente y a los destinatarios listados en visibleTo.
  const canSeeGroupMessage = (data) => {
    if (!data.onlyForTutor) return true;
    const uid = communityState.activeUser?.uid;
    if (!uid) return false;
    const visible = Array.isArray(data.visibleTo)
      ? data.visibleTo
      : [data.senderId, ...(data.allowedTutorIds || [])];
    return visible.includes(uid);
  };
  // Se piden los más recientes; el botón de arriba amplía el historial.
  let messageLimit = GROUP_PAGE_SIZE;
  let heightBeforeOlder = 0;
  const renderGroupMessages = (snapshot) => {
    lastGroupSnapshot = snapshot;
    if (activeGroupChatId !== groupId) return;
    messages.replaceChildren();
    if (snapshot.empty) appendEmpty(messages, "Aún no hay mensajes en este grupo.");
    if (snapshot.size >= messageLimit) {
      messages.appendChild(
        createOlderButton(() => {
          heightBeforeOlder = messages.scrollHeight;
          messageLimit += GROUP_PAGE_SIZE;
          listenGroupMessages();
        }),
      );
    }
    [...snapshot.docs].reverse().forEach((item) => {
      const data = item.data();
      if (!canSeeGroupMessage(data)) return;
      if (data.hiddenFor?.includes(communityState.activeUser?.uid)) return;
      renderedMessages.set(item.id, data);
      const row = document.createElement("article");
      row.dataset.messageId = item.id;
      if (data.deletedForAll) {
        row.className = `group-chat-message is-deleted${data.authorId === communityState.activeUser?.uid ? " is-own" : ""}`;
        const deletedText = document.createElement("small");
        deletedText.className = "group-chat-deleted";
        deletedText.textContent = "🚫 Mensaje eliminado";
        row.appendChild(deletedText);
        messages.appendChild(row);
        return;
      }
      row.className = `group-chat-message${data.authorId === communityState.activeUser?.uid ? " is-own" : ""}`;
      const author = document.createElement("small");
      author.className = "group-chat-author";
      author.textContent = data.authorName || "Estudiante";
      author.style.color = groupColor(data.authorId);
      const body = document.createElement("div");
      body.className = "group-chat-message-content";
      if (data.text) {
        const text = document.createElement("div");
        text.className = "group-chat-message-text";
        const link = writeLinkedText(text, data.text);
        body.appendChild(text);
        if (link) addLinkPreview(body, link, messages);
      }
      const imageUrl = data.imageUrl || data.image;
      if (imageUrl) {
        const image = document.createElement("img");
        image.className = "group-chat-image";
        image.src = imageUrl;
        image.alt = `Imagen enviada por ${data.authorName || "Estudiante"}`;
        image.loading = "lazy";
        image.addEventListener("click", () => window.open(imageUrl, "_blank", "noopener,noreferrer"));
        body.appendChild(image);
      }
      if (data.filePath) body.appendChild(createFileCard(data));
      const audioUrl = data.audioUrl || data.audio || data.voiceUrl;
      if (audioUrl) {
        const audio = document.createElement("audio");
        audio.className = "group-chat-audio";
        audio.controls = true;
        audio.preload = "metadata";
        audio.src = audioUrl;
        body.appendChild(audio);
      }
      if (data.onlyForTutor) {
        row.classList.add("is-private");
        if (groupPrivacy.isTutor) row.classList.add("is-tutor-view");
        const badge = document.createElement("span");
        badge.className = "group-private-badge";
        badge.textContent = "🔒 Privado · Solo tutor";
        badge.title = "Este mensaje solo es visible para el remitente y el tutor verificado";
        row.append(badge);
      }
      row.append(author, body, createMoreButton(item.id, messages));
      // El tutor puede responder en privado al estudiante que le escribió.
      if (data.onlyForTutor && groupPrivacy.isTutor && data.senderId !== communityState.activeUser?.uid) {
        const replyBtn = document.createElement("button");
        replyBtn.type = "button";
        replyBtn.className = "group-private-reply-btn";
        replyBtn.textContent = "↩ Responder en privado";
        replyBtn.addEventListener("click", () => {
          groupPrivacy.target = { uid: data.senderId, name: data.authorName || "Estudiante" };
          refreshPrivateBar();
          input.focus();
        });
        row.append(replyBtn);
      }
      messages.appendChild(row);
    });
    messages.scrollTop = messages.scrollHeight - heightBeforeOlder;
    heightBeforeOlder = 0;
    // Si llegamos desde una notificación privada, enfoca y resalta ese mensaje.
    if (groupChatState.pendingFocusMessageId) {
      const target = messages.querySelector(
        `[data-message-id="${CSS.escape(groupChatState.pendingFocusMessageId)}"]`,
      );
      if (target) {
        target.scrollIntoView({ block: "center", behavior: "smooth" });
        target.classList.add("is-highlight");
        setTimeout(() => target.classList.remove("is-highlight"), 2400);
        groupChatState.pendingFocusMessageId = "";
      }
    }
  };
  const listenGroupMessages = () => {
    unsubscribeGroupMessages?.();
    unsubscribeGroupMessages = onSnapshot(
      query(
        collection(db, "campusGroups", groupId, "messages"),
        orderBy("createdAt", "desc"),
        limit(messageLimit),
      ),
      renderGroupMessages,
      (error) => appendEmpty(messages, `No se pudo cargar el chat: ${error.message}`),
    );
  };
  listenGroupMessages();
  const form = chat.querySelector(".group-chat-form");
  const input = chat.querySelector(".group-chat-input");

  // Barra compacta sobre el formulario: opción "Solo para el tutor" o respuesta privada del tutor.
  chat.querySelector(".group-private-bar")?.remove();
  const privateBar = document.createElement("div");
  privateBar.className = "group-private-bar hidden";
  privateBar.innerHTML =
    '<label class="group-private-chip" title="Solo el tutor verificado verá este mensaje"><input type="checkbox" class="group-private-toggle" aria-label="Enviar solo al tutor"><span>🔒 Solo para el tutor</span></label><span class="group-private-reply" hidden><span class="group-private-reply-text"></span><button type="button" class="group-private-reply-clear" aria-label="Cancelar respuesta privada">×</button></span>';
  form.insertAdjacentElement("beforebegin", privateBar);
  const privateToggle = privateBar.querySelector(".group-private-toggle");
  const privateChip = privateBar.querySelector(".group-private-chip");
  const replyBox = privateBar.querySelector(".group-private-reply");
  const replyText = privateBar.querySelector(".group-private-reply-text");
  const refreshPrivateBar = () => {
    const hasReply = Boolean(groupPrivacy.target);
    const canChoose = groupPrivacy.tutorIds.length > 0 && !groupPrivacy.isTutor;
    privateChip.hidden = hasReply || !canChoose;
    replyBox.hidden = !hasReply;
    replyText.textContent = hasReply ? `↩ Privado para ${groupPrivacy.target.name}` : "";
    privateBar.classList.toggle("hidden", !hasReply && !canChoose);
  };
  privateBar.querySelector(".group-private-reply-clear").onclick = () => {
    groupPrivacy.target = null;
    refreshPrivateBar();
  };
  // Carga los tutores del grupo y si el usuario actual es tutor; después vuelve a pintar los mensajes.
  // Con internet lento la consulta puede fallar: se repite hasta lograrlo o hasta que se cierre el chat.
  const thisOpening = messages.messageMenu;
  const isStillOpen = () => activeGroupChatId === groupId && messages.messageMenu === thisOpening;
  const refreshGroupTutors = async (attempt = 0) => {
    try {
      const groupSnap = await getDoc(doc(db, "campusGroups", groupId));
      const tutors = await findVerifiedTutorIds(groupSnap.data()?.memberIds || []);
      if (!isStillOpen()) return;
      groupPrivacy.isTutor = tutors.includes(communityState.activeUser?.uid);
      groupPrivacy.tutorIds = tutors.filter((uid) => uid !== communityState.activeUser?.uid);
      refreshPrivateBar();
      if (lastGroupSnapshot) renderGroupMessages(lastGroupSnapshot);
    } catch (error) {
      console.warn("No se pudo cargar la información de tutores del grupo:", error);
      setTimeout(
        () => {
          if (isStillOpen()) refreshGroupTutors(attempt + 1);
        },
        Math.min(2000 * 2 ** attempt, 30000),
      );
    }
  };
  refreshPrivateBar();
  refreshGroupTutors();
  const imageInput = chat.querySelector(".group-chat-image-input");
  const imagePreview = chat.querySelector(".group-chat-image-preview");
  const audioPreview = chat.querySelector(".group-chat-audio-preview");
  const recordButton = chat.querySelector(".group-chat-record");
  const mediaStatus = chat.querySelector(".group-chat-media-status");
  const filePicker = bindFilePicker(chat, (text) => {
    mediaStatus.textContent = text;
  });
  const showRecording = (active) => {
    recordButton.classList.toggle("is-recording", active);
    recordButton.setAttribute("aria-label", active ? "Detener grabación" : "Grabar audio");
  };
  showRecording(false);
  let selectedImage = null;
  let recordedAudio = null;
  let recordingLimitTimer = null;

  imageInput.onchange = () => {
    const file = imageInput.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/") || file.size > 10 * 1024 * 1024) {
      imageInput.value = "";
      mediaStatus.textContent = "Elige una imagen de hasta 10 MB.";
      return;
    }
    selectedImage = file;
    if (imagePreview.src.startsWith("blob:")) URL.revokeObjectURL(imagePreview.src);
    imagePreview.src = URL.createObjectURL(file);
    imagePreview.classList.remove("hidden");
    chat.querySelector(".group-chat-clear-image").classList.remove("hidden");
    mediaStatus.textContent = `Imagen lista: ${file.name}`;
  };
  chat.querySelector(".group-chat-clear-image").onclick = () => {
    selectedImage = null;
    imageInput.value = "";
    if (imagePreview.src.startsWith("blob:")) URL.revokeObjectURL(imagePreview.src);
    imagePreview.removeAttribute("src");
    imagePreview.classList.add("hidden");
    chat.querySelector(".group-chat-clear-image").classList.add("hidden");
    mediaStatus.textContent = "";
  };
  chat.querySelector(".group-chat-clear-audio").onclick = () => {
    recordedAudio = null;
    audioPreview.pause();
    if (audioPreview.src.startsWith("blob:")) URL.revokeObjectURL(audioPreview.src);
    audioPreview.removeAttribute("src");
    audioPreview.classList.add("hidden");
    chat.querySelector(".group-chat-clear-audio").classList.add("hidden");
    mediaStatus.textContent = "";
  };
  recordButton.onclick = async () => {
    if (activeGroupRecorder?.state === "recording") {
      activeGroupRecorder.stop();
      showRecording(false);
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
      mediaStatus.textContent = "Este navegador no permite grabar audio.";
      return;
    }
    let recordingStream;
    try {
      recordingStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (activeGroupChatId !== groupId) {
        recordingStream.getTracks().forEach((track) => track.stop());
        return;
      }
      activeGroupMediaStream = recordingStream;
      const recorder = new MediaRecorder(recordingStream);
      activeGroupRecorder = recorder;
      const chunks = [];
      recorder.ondataavailable = (event) => {
        if (event.data.size) chunks.push(event.data);
      };
      recorder.onstop = () => {
        clearTimeout(recordingLimitTimer);
        recordingStream.getTracks().forEach((track) => track.stop());
        if (activeGroupMediaStream === recordingStream) activeGroupMediaStream = null;
        if (chunks.length && activeGroupChatId === groupId) {
          recordedAudio = new Blob(chunks, { type: recorder.mimeType || "audio/webm" });
          audioPreview.src = URL.createObjectURL(recordedAudio);
          audioPreview.classList.remove("hidden");
          chat.querySelector(".group-chat-clear-audio").classList.remove("hidden");
          mediaStatus.textContent = "Audio listo para enviar.";
        }
        if (activeGroupRecorder === recorder) activeGroupRecorder = null;
        showRecording(false);
      };
      recorder.start();
      recordingLimitTimer = setTimeout(() => {
        if (recorder.state === "recording") recorder.stop();
        showRecording(false);
        mediaStatus.textContent = "Grabación detenida al llegar a 60 segundos.";
      }, 60000);
      showRecording(true);
      mediaStatus.textContent = "Grabando… vuelve a pulsar para detener (máximo 60 segundos).";
    } catch (error) {
      mediaStatus.textContent = `No se pudo acceder al micrófono: ${error.message}`;
      recordingStream?.getTracks().forEach((track) => track.stop());
      if (activeGroupMediaStream === recordingStream) activeGroupMediaStream = null;
      activeGroupRecorder = null;
    }
  };

  form.onsubmit = async (event) => {
    event.preventDefault();
    const text = escapeText(input.value);
    if (
      (!text && !selectedImage && !recordedAudio && !filePicker.file) ||
      !communityState.activeUser ||
      activeGroupChatId !== groupId
    )
      return;
    const send = form.querySelector("button[type='submit']");
    send.disabled = true;
    let uploadedPath = "";
    try {
      const groupSnap = await getDoc(doc(db, "campusGroups", groupId));
      if (
        !groupSnap.exists() ||
        !(groupSnap.data().memberIds || []).includes(communityState.activeUser.uid)
      ) {
        throw new Error("Ya no perteneces a este grupo.");
      }
      const userSnap = await getDoc(doc(db, "users", communityState.activeUser.uid));
      const media = {};
      if (selectedImage) media.imageUrl = await uploadGroupChatMedia(selectedImage, "image");
      if (recordedAudio) {
        if (recordedAudio.size > 15 * 1024 * 1024) throw new Error("El audio supera el límite de 15 MB.");
        const extension = recordedAudio.type.includes("mp4")
          ? "m4a"
          : recordedAudio.type.includes("ogg")
            ? "ogg"
            : "webm";
        const audioFile = new File([recordedAudio], `audio-grupo-${Date.now()}.${extension}`, {
          type: recordedAudio.type || "audio/webm",
        });
        media.audioUrl = await uploadGroupChatMedia(audioFile, "video");
      }
      if (filePicker.file) {
        mediaStatus.textContent = "Subiendo archivo…";
        Object.assign(media, await uploadChatFile(filePicker.file, groupId));
        uploadedPath = media.filePath;
      }
      // Metadatos de privacidad: solo remitente y tutores (o el estudiante destinatario de una respuesta privada).
      const wantsPrivate =
        Boolean(groupPrivacy.target) || Boolean(privateToggle.checked && !groupPrivacy.isTutor);
      let privacy = {};
      if (wantsPrivate) {
        if (groupPrivacy.target) {
          if (!groupPrivacy.isTutor) throw new Error("Solo el tutor puede responder en privado.");
          privacy = {
            onlyForTutor: true,
            senderId: communityState.activeUser.uid,
            allowedTutorIds: [communityState.activeUser.uid],
            privateToUid: groupPrivacy.target.uid,
            visibleTo: [communityState.activeUser.uid, groupPrivacy.target.uid],
          };
        } else {
          const tutorIds = await findVerifiedTutorIds(groupSnap.data().memberIds || []);
          const others = tutorIds.filter((uid) => uid !== communityState.activeUser.uid);
          if (!others.length) throw new Error("Este grupo no tiene tutores verificados.");
          privacy = {
            onlyForTutor: true,
            senderId: communityState.activeUser.uid,
            allowedTutorIds: others,
            visibleTo: [communityState.activeUser.uid, ...others],
          };
        }
      }
      const authorName = userSnap.exists()
        ? displayName(userSnap.data())
        : communityState.activeUser.displayName || "Estudiante";
      const messageRef = await addDoc(collection(db, "campusGroups", groupId, "messages"), {
        authorId: communityState.activeUser.uid,
        authorName,
        text,
        ...media,
        ...privacy,
        createdAt: serverTimestamp(),
      });
      uploadedPath = "";
      // Aviso genérico a los tutores (sin contenido ni nombre del mensaje privado).
      if (privacy.onlyForTutor && !groupPrivacy.target) {
        const groupTitle = chat.querySelector(".group-chat-title")?.textContent || "grupo";
        const notifyText = `Tienes un mensaje privado nuevo en el grupo “${groupTitle}”.`;
        await Promise.allSettled(
          privacy.allowedTutorIds.map((uid) =>
            addDoc(collection(db, "notifications"), {
              to: uid,
              userId: uid,
              recipientId: uid,
              from: communityState.activeUser.uid,
              senderId: communityState.activeUser.uid,
              type: "group_private_message",
              message: notifyText,
              text: notifyText,
              groupId,
              messageId: messageRef.id,
              read: false,
              createdAt: serverTimestamp(),
            }),
          ),
        );
      }
      input.value = "";
      privateToggle.checked = false;
      groupPrivacy.target = null;
      refreshPrivateBar();
      selectedImage = null;
      recordedAudio = null;
      filePicker.clear();
      imageInput.value = "";
      if (imagePreview.src.startsWith("blob:")) URL.revokeObjectURL(imagePreview.src);
      imagePreview.removeAttribute("src");
      imagePreview.classList.add("hidden");
      chat.querySelector(".group-chat-clear-image").classList.add("hidden");
      audioPreview.pause();
      if (audioPreview.src.startsWith("blob:")) URL.revokeObjectURL(audioPreview.src);
      audioPreview.removeAttribute("src");
      audioPreview.classList.add("hidden");
      chat.querySelector(".group-chat-clear-audio").classList.add("hidden");
      mediaStatus.textContent = "";
    } catch (error) {
      mediaStatus.textContent = "";
      // El mensaje no salió: no deja el archivo suelto en el almacén.
      removeChatFiles(uploadedPath);
      alert(`No se pudo enviar el mensaje: ${error.message}`);
    } finally {
      send.disabled = false;
    }
  };
  input.focus();
}
