// Envía mensajes, imágenes y documentos, y marca los recibidos como leídos.
import { elements } from "../../nucleo/elementos.js";
import { getCurrentUser } from "../../nucleo/estado.js";
import { uploadFile } from "../../nucleo/archivos.js";
import {
  addDoc,
  collection,
  db,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from "../../nucleo/supabase/index.js";
import { bindFilePicker, createFileControls, removeChatFiles, uploadChatFile } from "../grupos/adjuntos.js";
import { chatState } from "./estado-chat.js";

// Marca mensajes como leídos
export async function markMessagesAsRead(chatId, senderId) {
  const settingsSnap = await getDoc(doc(db, "chatSettings", chatId));
  const settings = settingsSnap.exists() ? settingsSnap.data() : {};
  if (settings.readReceiptsDisabledFor === getCurrentUser()?.uid) return;
  const messagesCol = collection(db, "chats", chatId, "messages");
  const unreadQ = query(messagesCol, where("sender", "==", senderId), where("read", "==", false));
  const unreadSnap = await getDocs(unreadQ);
  unreadSnap.forEach((docSnap) => {
    updateDoc(docSnap.ref, { read: true, readTimestamp: serverTimestamp() }).catch(() => {});
  });
}

export function iniciarEnviar() {
  // Manejo selección imagen en chat con previsualización miniatura
  elements.chatImageInput.onchange = () => {
    const file = elements.chatImageInput.files[0];
    if (!file) {
      chatState.chatImageData = null;
      elements.chatImagePreview.style.display = "none";
      elements.chatImagePreview.src = "";
      elements.chatImageClearBtn.style.display = "none";
      elements.chatForm.classList.remove("has-image");
      return;
    }
    const reader = new FileReader();
    reader.onload = (e) => {
      elements.chatImagePreview.src = e.target.result;
      elements.chatImagePreview.style.display = "block";
      elements.chatImageClearBtn.style.display = "inline-block";
      elements.chatImagePreview.style.maxWidth = "80%";
      elements.chatImagePreview.style.maxHeight = "200px";
      elements.chatImagePreview.style.borderRadius = "12px";
      elements.chatImagePreview.style.objectFit = "contain";
      chatState.chatImageData = file;
      elements.chatForm.classList.add("has-image");
    };
    reader.readAsDataURL(file);
  };
  // Botón para eliminar imagen seleccionada
  elements.chatImageClearBtn.onclick = () => {
    chatState.chatImageData = null;
    elements.chatImagePreview.style.display = "none";
    elements.chatImagePreview.src = "";
    elements.chatImageClearBtn.style.display = "none";
    elements.chatImageInput.value = "";
    elements.chatForm.classList.remove("has-image");
  };
  // Clip para documentos, con su ficha y su aviso debajo del campo de texto.
  const file = createFileControls("chat-file-label");
  const fileStatus = document.createElement("small");
  fileStatus.className = "chat-file-status";
  fileStatus.setAttribute("role", "status");
  elements.chatInput.before(file.button);
  elements.chatForm.append(file.preview, fileStatus);
  const notifyFile = (text) => {
    fileStatus.textContent = text;
  };
  chatState.filePicker = bindFilePicker(elements.chatForm, notifyFile);
  const sendButton = elements.chatForm.querySelector("button[type='submit']");

  // Envío mensaje con o sin imagen o documento
  elements.chatForm.onsubmit = async (e) => {
    e.preventDefault();
    if (!getCurrentUser() || !chatState.chatWithUser) return;
    const text = elements.chatInput.value.trim();
    if ((!text && !chatState.chatImageData && !chatState.filePicker.file) || sendButton.disabled) return;
    // El destinatario se fija antes de subir archivos: se puede cambiar de chat mientras tanto.
    const receiver = chatState.chatWithUser;
    const chatId = [getCurrentUser().uid, receiver].sort().join("_");
    let uploaded = null;
    sendButton.disabled = true;
    try {
      let imageUrl = null;
      if (chatState.chatImageData) {
        imageUrl = await uploadFile(chatState.chatImageData, "image");
      }

      if (chatState.filePicker.file) {
        notifyFile("Subiendo archivo…");
        uploaded = await uploadChatFile(chatState.filePicker.file, chatId);
      }
      const messagesCol = collection(db, "chats", chatId, "messages");

      await addDoc(messagesCol, {
        sender: getCurrentUser().uid,
        receiver,
        message: text || "",
        image: imageUrl || null,
        ...uploaded,
        timestamp: serverTimestamp(),
        read: false,
        readTimestamp: null,
      });

      uploaded = null;
      if (chatState.chatWithUser !== receiver) return;
      chatState.filePicker.clear();
      elements.chatInput.value = "";
      chatState.chatImageData = null;
      elements.chatImagePreview.style.display = "none";
      elements.chatImagePreview.src = "";
      elements.chatImageClearBtn.style.display = "none";
      elements.chatImageInput.value = "";
      elements.chatForm.classList.remove("has-image");
    } catch (e) {
      notifyFile("");
      removeChatFiles(uploaded?.filePath);
      alert("Error enviando mensaje: " + e.message);
    } finally {
      sendButton.disabled = false;
    }
  };
}
