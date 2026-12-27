// Burbuja de un mensaje: texto, imagen, nota de voz y acciones.
import { openImageLightbox } from "../../interfaz/visor-imagenes.js";
import { getCurrentUser } from "../../nucleo/estado.js";
import { formatReadTimestamp } from "../../nucleo/utilidades.js";
import { db, deleteDoc, doc } from "../../nucleo/supabase/index.js";
import { chatState } from "./estado-chat.js";

// Reproductor de notas de voz. Los audios recién grabados no siempre indican su duración: se usa la conocida.
export function createVoicePlayer(url, knownSeconds = 0) {
  const audioContainer = document.createElement("div");
  audioContainer.className = "audio-player-container";

  const audioEl = document.createElement("audio");
  audioEl.preload = "metadata";
  audioEl.src = url;
  audioEl.title = "Nota de voz";
  audioEl.className = "voice-audio-source";

  const playButton = document.createElement("button");
  playButton.type = "button";
  playButton.className = "voice-play-button";
  playButton.setAttribute("aria-label", "Reproducir nota de voz");
  playButton.textContent = "▶";

  const playerDetails = document.createElement("div");
  playerDetails.className = "voice-player-details";

  const progress = document.createElement("input");
  progress.type = "range";
  progress.className = "voice-progress";
  progress.min = "0";
  progress.max = "0";
  progress.value = "0";
  progress.setAttribute("aria-label", "Progreso de la nota de voz");

  const times = document.createElement("div");
  times.className = "voice-times";
  const elapsed = document.createElement("span");
  const duration = document.createElement("span");
  elapsed.textContent = "0:00";
  duration.textContent = "0:00";
  times.append(elapsed, duration);

  const formatAudioTime = (seconds) => {
    if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60)
      .toString()
      .padStart(2, "0");
    return `${mins}:${secs}`;
  };
  const syncAudioProgress = () => {
    const total = Number.isFinite(audioEl.duration) ? audioEl.duration : knownSeconds;
    progress.max = String(total);
    progress.value = String(audioEl.currentTime || 0);
    elapsed.textContent = formatAudioTime(audioEl.currentTime);
    duration.textContent = formatAudioTime(total);
  };

  playButton.onclick = async () => {
    if (audioEl.paused) {
      try {
        await audioEl.play();
      } catch (error) {
        console.warn("No se pudo reproducir la nota de voz:", error);
      }
    } else {
      audioEl.pause();
    }
  };
  audioEl.addEventListener("loadedmetadata", syncAudioProgress);
  audioEl.addEventListener("durationchange", syncAudioProgress);
  audioEl.addEventListener("timeupdate", syncAudioProgress);
  audioEl.addEventListener("play", () => {
    playButton.textContent = "Ⅱ";
    playButton.setAttribute("aria-label", "Pausar nota de voz");
  });
  audioEl.addEventListener("pause", () => {
    playButton.textContent = "▶";
    playButton.setAttribute("aria-label", "Reproducir nota de voz");
  });
  audioEl.addEventListener("ended", () => {
    audioEl.currentTime = 0;
    syncAudioProgress();
    playButton.textContent = "▶";
    playButton.setAttribute("aria-label", "Reproducir nota de voz");
  });
  progress.addEventListener("input", () => {
    if (Number.isFinite(audioEl.duration)) audioEl.currentTime = Number(progress.value);
  });

  playerDetails.append(progress, times);
  syncAudioProgress();
  audioContainer.append(audioEl, playButton, playerDetails);
  return audioContainer;
}

// Mantener pulsado un mensaje propio permite eliminarlo.
function addDeleteOnLongPress(msgDiv, messageId) {
  let pressTimer = null;
  msgDiv.addEventListener("pointerdown", () => {
    pressTimer = setTimeout(() => {
      const shouldDelete = confirm("¿Eliminar este mensaje?");
      if (shouldDelete) {
        const chatId = [getCurrentUser().uid, chatState.chatWithUser].sort().join("_");
        deleteDoc(doc(db, "chats", chatId, "messages", messageId)).catch(() => {
          alert("No se pudo eliminar el mensaje.");
        });
      }
    }, 700);
  });
  msgDiv.addEventListener("pointerup", () => {
    if (pressTimer) {
      clearTimeout(pressTimer);
      pressTimer = null;
    }
  });
  msgDiv.addEventListener("pointerleave", () => {
    if (pressTimer) {
      clearTimeout(pressTimer);
      pressTimer = null;
    }
  });
}

// Mantener pulsado un mensaje recibido muestra su hora de envío.
function addTimestampOnLongPress(msgDiv, msg) {
  let pressTimer = null;
  let tooltipDiv = null;

  function showTimestamp() {
    if (tooltipDiv) return;
    tooltipDiv = document.createElement("div");
    tooltipDiv.textContent = `Enviado: ${formatReadTimestamp(msg.timestamp)}`;
    tooltipDiv.style.position = "absolute";
    tooltipDiv.style.backgroundColor = "rgba(0,0,0,0.75)";
    tooltipDiv.style.color = "white";
    tooltipDiv.style.padding = "4px 8px";
    tooltipDiv.style.borderRadius = "6px";
    tooltipDiv.style.fontSize = "12px";
    tooltipDiv.style.top = "-28px";
    tooltipDiv.style.right = "0";
    tooltipDiv.style.whiteSpace = "nowrap";
    tooltipDiv.style.zIndex = "1000";
    msgDiv.style.position = "relative";
    msgDiv.appendChild(tooltipDiv);
  }

  function hideTimestamp() {
    if (tooltipDiv) {
      tooltipDiv.remove();
      tooltipDiv = null;
    }
  }

  msgDiv.addEventListener("pointerdown", () => {
    pressTimer = setTimeout(() => {
      showTimestamp();
    }, 700);
  });

  msgDiv.addEventListener("pointerup", () => {
    clearTimeout(pressTimer);
    pressTimer = null;
    hideTimestamp();
  });

  msgDiv.addEventListener("pointerleave", () => {
    clearTimeout(pressTimer);
    pressTimer = null;
    hideTimestamp();
  });
}

// Burbuja de un mensaje con su texto, imagen o nota de voz.
export function createMessageBubble(messageId, msg) {
  const msgDiv = document.createElement("div");
  msgDiv.className = "message " + (msg.sender === getCurrentUser()?.uid ? "sent" : "received");
  msgDiv.dataset.messageId = messageId;
  if (msg.image) msgDiv.classList.add("has-image");

  if (msg.audio) msgDiv.appendChild(createVoicePlayer(msg.audio));

  // Estilos mejorados al mensaje
  msgDiv.style.padding = "10px 14px";
  msgDiv.style.borderRadius = "20px";
  msgDiv.style.marginBottom = "8px";
  msgDiv.style.maxWidth = "85%";
  msgDiv.style.wordWrap = "break-word";
  msgDiv.style.fontSize = "15px";
  msgDiv.style.lineHeight = "1.3";
  msgDiv.style.boxShadow = "0 2px 8px rgba(0,0,0,0.1)";
  msgDiv.style.position = "relative";
  msgDiv.style.transition = "background-color 0.3s ease";

  // Diferenciar colores y sombras en modo claro y oscuro
  if (msg.sender === getCurrentUser()?.uid) {
    msgDiv.style.backgroundColor = "#007aff"; // azul claro
    msgDiv.style.color = "white";
    msgDiv.style.marginLeft = "auto";
    msgDiv.style.borderBottomRightRadius = "4px";
    msgDiv.style.boxShadow = "0 2px 10px rgba(0,122,255,0.6)";
  } else {
    msgDiv.style.backgroundColor = "#f1f0f0"; // gris muy claro
    msgDiv.style.color = "#222";
    msgDiv.style.marginRight = "auto";
    msgDiv.style.borderBottomLeftRadius = "4px";
    msgDiv.style.boxShadow = "0 2px 10px rgba(0,0,0,0.1)";
  }

  // Imagen dentro del mensaje
  if (msg.image) {
    const img = document.createElement("img");
    img.className = "chat-photo-thumb";
    img.src = msg.image;
    img.alt = "Imagen enviada";
    img.title = "Ver imagen";
    // Carga inmediata: con lazy-loading la burbuja se ajustaba a un tamaño 0 y la imagen no aparecía.
    img.loading = "eager";
    img.decoding = "async";
    img.style.maxWidth = "min(100%, 220px)";
    img.style.borderRadius = "12px";
    img.style.cursor = "pointer";
    img.style.marginTop = "6px";
    img.style.boxShadow = "0 4px 8px rgba(0,0,0,0.1)";
    // Si la URL no carga, se muestra un aviso en lugar de una burbuja vacía.
    img.onerror = () => {
      img.onerror = null;
      const fallback = document.createElement("div");
      fallback.className = "chat-image-error";
      fallback.textContent = "Imagen no disponible";
      img.replaceWith(fallback);
    };

    // Vista previa dentro de la app; al cerrarla se permanece en la misma conversación.
    img.onclick = () => openImageLightbox([msg.image]);
    msgDiv.appendChild(img);
  }

  // Texto si existe
  if (msg.message) {
    const msgText = document.createElement("div");
    msgText.textContent = msg.message;
    msgText.style.marginTop = msg.audio || msg.image ? "6px" : "0";
    msgDiv.appendChild(msgText);
  }

  // Mostrar leído y fecha solo para mensajes enviados
  if (msg.sender === getCurrentUser()?.uid && msg.read && !chatState.chatReadReceiptsDisabled) {
    msgDiv.classList.add("read");
    const readTime = document.createElement("div");
    readTime.className = "read-timestamp";
    readTime.textContent = `Leído: ${formatReadTimestamp(msg.readTimestamp || msg.timestamp)}`;
    readTime.style.fontSize = "11px";
    readTime.style.opacity = "0.6";
    readTime.style.marginTop = "4px";
    readTime.style.textAlign = "right";
    readTime.style.userSelect = "none";
    msgDiv.appendChild(readTime);
  }

  if (msg.sender === getCurrentUser()?.uid) addDeleteOnLongPress(msgDiv, messageId);
  else addTimestampOnLongPress(msgDiv, msg);
  return msgDiv;
}
