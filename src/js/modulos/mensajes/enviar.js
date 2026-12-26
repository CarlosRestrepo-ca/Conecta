// Envía mensajes e imágenes y marca los recibidos como leídos.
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
  // Envío mensaje con o sin imagen

  elements.chatForm.onsubmit = async (e) => {
    e.preventDefault();
    if (!getCurrentUser() || !chatState.chatWithUser) return;
    const text = elements.chatInput.value.trim();
    if (!text && !chatState.chatImageData) return;

    try {
      let imageUrl = null;
      if (chatState.chatImageData) {
        imageUrl = await uploadFile(chatState.chatImageData, "image");
      }

      const chatId = [getCurrentUser().uid, chatState.chatWithUser].sort().join("_");
      const messagesCol = collection(db, "chats", chatId, "messages");

      await addDoc(messagesCol, {
        sender: getCurrentUser().uid,
        receiver: chatState.chatWithUser,
        message: text || "",
        image: imageUrl || null,
        timestamp: serverTimestamp(),
        read: false,
        readTimestamp: null,
      });

      elements.chatInput.value = "";
      chatState.chatImageData = null;
      elements.chatImagePreview.style.display = "none";
      elements.chatImagePreview.src = "";
      elements.chatImageClearBtn.style.display = "none";
      elements.chatImageInput.value = "";
      elements.chatForm.classList.remove("has-image");
    } catch (e) {
      alert("Error enviando mensaje: " + e.message);
    }
  };
}
