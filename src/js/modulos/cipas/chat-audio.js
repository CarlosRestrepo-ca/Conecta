// Notas de voz del chat.
import { sendToChat, setChatBusy } from "./chat.js";
import { formatTime, scrollChatToEnd, setChatNotice } from "./comun.js";
import { cipasState, MAX_AUDIO_BYTES, MAX_AUDIO_SECONDS, ui } from "./estado.js";

// ---------- Notas de voz ----------
function pickAudioType() {
  if (!window.MediaRecorder?.isTypeSupported) return "";
  return (
    ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"].find((type) =>
      MediaRecorder.isTypeSupported(type),
    ) || ""
  );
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
  if (on) scrollChatToEnd();
}

export async function startRecording() {
  if (!cipasState.chatId) return;
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
    return setChatNotice("Tu navegador no permite grabar notas de voz.", true);
  }
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch (error) {
    const denied = error?.name === "NotAllowedError" || error?.name === "SecurityError";
    return setChatNotice(
      denied
        ? "Permiso de micrófono denegado. Actívalo en tu navegador para enviar notas de voz."
        : "No se pudo acceder al micrófono.",
      true,
    );
  }
  // Si el chat se cerró mientras se pedía el permiso, se libera el micrófono.
  if (!cipasState.chatId) {
    stream.getTracks().forEach((track) => track.stop());
    return;
  }
  let mediaRecorder;
  try {
    const type = pickAudioType();
    mediaRecorder = new MediaRecorder(stream, {
      audioBitsPerSecond: 24000,
      ...(type ? { mimeType: type } : {}),
    });
  } catch {
    stream.getTracks().forEach((track) => track.stop());
    return setChatNotice("No se pudo iniciar la grabación en este navegador.", true);
  }
  const state = {
    mediaRecorder,
    stream,
    chatId: cipasState.chatId,
    chunks: [],
    startedAt: Date.now(),
    discard: false,
    timer: null,
    timeout: null,
  };
  mediaRecorder.ondataavailable = (event) => {
    if (event.data?.size) state.chunks.push(event.data);
  };
  mediaRecorder.onstop = () => finishRecording(state);
  cipasState.recorder = state;
  setChatNotice("");
  setRecordingUi(true);
  const tick = () => {
    ui.recText.textContent = `Grabando ${formatTime(Math.floor((Date.now() - state.startedAt) / 1000))} · máx. ${formatTime(MAX_AUDIO_SECONDS)}`;
  };
  tick();
  state.timer = setInterval(tick, 250);
  state.timeout = setTimeout(() => stopRecording(true), MAX_AUDIO_SECONDS * 1000);
  mediaRecorder.start();
}

export function stopRecording(send) {
  if (!cipasState.recorder) return;
  cipasState.recorder.discard = !send;
  if (cipasState.recorder.mediaRecorder.state !== "inactive") cipasState.recorder.mediaRecorder.stop();
  else finishRecording(cipasState.recorder);
}

async function finishRecording(state) {
  if (cipasState.recorder !== state) return;
  cipasState.recorder = null;
  clearInterval(state.timer);
  clearTimeout(state.timeout);
  state.stream.getTracks().forEach((track) => track.stop());
  setRecordingUi(false);
  if (state.discard) return;
  const seconds = Math.max(1, Math.round((Date.now() - state.startedAt) / 1000));
  const blob = new Blob(state.chunks, { type: state.mediaRecorder.mimeType || "audio/webm" });
  if (!blob.size) return setChatNotice("No se captó audio. Inténtalo de nuevo.", true);
  if (blob.size > MAX_AUDIO_BYTES)
    return setChatNotice("La nota de voz es demasiado pesada. Grábala más corta.", true);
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
