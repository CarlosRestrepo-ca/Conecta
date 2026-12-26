// Graba y envía notas de voz.
import { elements } from "../../nucleo/elementos.js";
import { getCurrentUser } from "../../nucleo/estado.js";
import { uploadFile } from "../../nucleo/archivos.js";
import { addDoc, collection, db, serverTimestamp } from "../../nucleo/supabase/index.js";
import { chatState } from "./estado-chat.js";

// Botón para grabar una nota de voz mientras se mantiene pulsado.
export function setupVoiceRecorder() {
  // Variables para grabación de audio
  let mediaRecorder = null;
  let audioChunks = [];
  let isMicPointerDown = false;

  // Botón compacto de grabación: se mantiene la grabación al presionar.
  const micButton = document.createElement("button");
  micButton.type = "button";
  micButton.className = "chat-mic-button";
  micButton.title = "Mantén presionado para grabar nota de voz";
  micButton.setAttribute("aria-label", "Mantén presionado para grabar nota de voz");
  micButton.innerHTML =
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 14a3 3 0 0 0 3-3V5a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3Zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.92V21h2v-3.08A7 7 0 0 0 19 11h-2Z"/></svg>';

  // Eliminar micButton anterior si existe para evitar duplicados
  const oldMic = elements.chatForm.querySelector("button[title='Mantén presionado para grabar nota de voz']");
  if (oldMic) {
    oldMic.remove();
  }

  // Insertar botón micro a la izquierda del #chatInput
  elements.chatForm.insertBefore(micButton, elements.chatInput);

  // Cambiar el estilo del chatInput para que tenga algo de flex-grow ajustado
  elements.chatInput.style.flexGrow = "1";

  // Función para solicitar permiso micrófono
  async function requestMicPermission() {
    try {
      return await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      alert("Permiso para el micrófono denegado o no disponible.");
      return null;
    }
  }

  // Cambiar estado visual de botón micrófono
  function updateMicButtonRecording(isRecording) {
    micButton.classList.toggle("is-recording", isRecording);
    micButton.setAttribute("aria-pressed", String(isRecording));
    micButton.title = isRecording
      ? "Grabando… suelta para enviar"
      : "Mantén presionado para grabar nota de voz";
  }

  // Evento pointerdown para empezar grabación manteniendo pulsado
  micButton.addEventListener("pointerdown", async (ev) => {
    ev.preventDefault();
    isMicPointerDown = true;
    if (!getCurrentUser() || !chatState.chatWithUser) {
      isMicPointerDown = false;
      alert("Debes iniciar sesión y seleccionar un chat.");
      return;
    }
    if (mediaRecorder && mediaRecorder.state === "recording") {
      isMicPointerDown = false;
      alert("Por favor, suelta el botón del micrófono primero.");
      return;
    }
    const stream = await requestMicPermission();
    if (!stream) {
      isMicPointerDown = false;
      return;
    }
    if (!isMicPointerDown) {
      stream.getTracks().forEach((track) => track.stop());
      return;
    }

    try {
      mediaRecorder = new MediaRecorder(stream);
      audioChunks = [];

      mediaRecorder.ondataavailable = (event) => {
        audioChunks.push(event.data);
      };

      mediaRecorder.onstop = async () => {
        const audioBlob = new Blob(audioChunks, { type: "audio/webm" });
        audioChunks = [];
        stream.getTracks().forEach((track) => track.stop());
        try {
          const audioUrl = await uploadFile(audioBlob, "audio");
          const chatId = [getCurrentUser().uid, chatState.chatWithUser].sort().join("_");
          const messagesCol = collection(db, "chats", chatId, "messages");

          await addDoc(messagesCol, {
            sender: getCurrentUser().uid,
            receiver: chatState.chatWithUser,
            message: "",
            image: null,
            audio: audioUrl,
            timestamp: serverTimestamp(),
            read: false,
            readTimestamp: null,
          });
        } catch (err) {
          alert("Error enviando nota de voz: " + err.message);
        }
      };

      mediaRecorder.start();
      updateMicButtonRecording(true);
    } catch (error) {
      stream.getTracks().forEach((track) => track.stop());
      isMicPointerDown = false;
      alert("No se pudo iniciar la grabación: " + error.message);
    }
  });

  // Evento pointerup para detener grabación y enviar nota de voz
  micButton.addEventListener("pointerup", (ev) => {
    ev.preventDefault();
    isMicPointerDown = false;
    if (mediaRecorder && mediaRecorder.state === "recording") {
      mediaRecorder.stop();
      updateMicButtonRecording(false);
    }
  });

  // Cancelar grabación si puntero sale del botón
  micButton.addEventListener("pointercancel", (ev) => {
    ev.preventDefault();
    isMicPointerDown = false;
    if (mediaRecorder && mediaRecorder.state === "recording") {
      mediaRecorder.stop();
      updateMicButtonRecording(false);
    }
  });

  micButton.addEventListener("pointerleave", (ev) => {
    if (ev.buttons === 1) isMicPointerDown = false;
    if (ev.buttons === 1 && mediaRecorder && mediaRecorder.state === "recording") {
      mediaRecorder.stop();
      updateMicButtonRecording(false);
    }
  });
}
