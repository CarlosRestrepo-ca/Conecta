// Editor de historias: vista previa, fondo y validaciones.

export const storyForm = document.getElementById("storyForm");
export const storyText = document.getElementById("storyText");
export const storyFileInput = document.getElementById("storyMediaInput");
export const storyUploadZone = document.getElementById("storyUploadZone");
export const storyTextPanel = document.getElementById("storyTextPanel");
export const openStoryTextButton = document.getElementById("openStoryTextBtn");
const storyPreview = document.getElementById("storyMediaPreview");
const storyPreviewContent = document.getElementById("storyMediaPreviewContent");
const storyMediaStatus = document.getElementById("storyMediaStatus");
const storyPublishButton = document.getElementById("publishStoryBtn");
const storyCharacterCount = document.getElementById("storyCharacterCount");
const clearStoryMediaButton = document.getElementById("clearStoryMediaBtn");
const backgroundColorInput = document.getElementById("storyBackgroundColor");
export const storyViewerText = document.getElementById("storyViewerText");
let storyPreviewUrl = "";
let storyFileValid = true;
export let selectedStoryBackground = backgroundColorInput?.value || "#2176ff";
export function updateStoryCharacterCount() {
  if (storyCharacterCount && storyText) {
    storyCharacterCount.textContent = `${storyText.value.length}/500`;
  }
}

export function getStoryTextColor(color) {
  const hex = color.slice(1);
  const luminance = [0, 2, 4]
    .map((index) => parseInt(hex.slice(index, index + 2), 16) / 255)
    .map((channel) => (channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4))
    .reduce((sum, channel, index) => sum + channel * [0.2126, 0.7152, 0.0722][index], 0);
  return luminance > 0.48 ? "#172033" : "#ffffff";
}

export function updateStoryBackground(color) {
  if (!/^#[0-9a-f]{6}$/i.test(color)) return;
  selectedStoryBackground = color;
  if (backgroundColorInput) backgroundColorInput.value = color;
  document.querySelectorAll("[data-story-background]").forEach((button) => {
    const selected = button.dataset.storyBackground.toLowerCase() === color.toLowerCase();
    button.classList.toggle("is-selected", selected);
    button.setAttribute("aria-pressed", String(selected));
  });
  storyTextPanel?.style.setProperty("--story-background", color);
  if (storyText) {
    storyText.style.setProperty("--story-texto", getStoryTextColor(color));
  }
}

export function clearStoryPreview({ clearInput = true } = {}) {
  if (storyPreviewUrl) URL.revokeObjectURL(storyPreviewUrl);
  storyPreviewUrl = "";
  storyPreviewContent?.replaceChildren();
  storyPreview?.classList.add("hidden");
  storyForm?.classList.remove("con-archivo");
  storyFileValid = true;
  if (clearInput && storyFileInput) storyFileInput.value = "";
  if (storyPublishButton) {
    storyPublishButton.disabled = false;
    storyPublishButton.classList.toggle(
      "hidden",
      !storyTextPanel || storyTextPanel.classList.contains("hidden"),
    );
  }
  if (storyMediaStatus) {
    storyMediaStatus.textContent = "Una foto, un video de hasta 30 segundos o un texto con color.";
    storyMediaStatus.classList.remove("is-error");
  }
}

function rejectStoryFile(message) {
  clearStoryPreview();
  storyFileValid = true;
  if (storyMediaStatus) {
    storyMediaStatus.textContent = message;
    storyMediaStatus.classList.add("is-error");
  }
  storyFileInput?.focus();
}

export function previewStoryFile(file) {
  if (!file) {
    clearStoryPreview();
    return;
  }
  if (!file.type.startsWith("image/") && !file.type.startsWith("video/")) {
    rejectStoryFile("Selecciona un archivo de imagen o video.");
    return;
  }

  clearStoryPreview({ clearInput: false });
  storyForm?.classList.add("con-archivo");
  storyFileValid = !file.type.startsWith("video/");
  storyPreviewUrl = URL.createObjectURL(file);
  const media = document.createElement(file.type.startsWith("video/") ? "video" : "img");
  media.src = storyPreviewUrl;
  media.className = "story-media-preview-item";
  if (media instanceof HTMLVideoElement) {
    media.controls = true;
    media.playsInline = true;
    media.preload = "metadata";
    media.addEventListener(
      "loadedmetadata",
      () => {
        if (media.duration > 30) {
          rejectStoryFile("El video supera los 30 segundos. Elige uno más corto.");
          return;
        }
        storyFileValid = true;
        if (storyPublishButton) storyPublishButton.disabled = false;
        if (storyMediaStatus) {
          storyMediaStatus.textContent = "Video listo para publicar.";
          storyMediaStatus.classList.remove("is-error");
        }
      },
      { once: true },
    );
    media.addEventListener(
      "error",
      () => rejectStoryFile("No se pudo leer el video. Prueba con otro archivo."),
      { once: true },
    );
    if (storyPublishButton) storyPublishButton.disabled = true;
    if (storyMediaStatus) storyMediaStatus.textContent = "Revisando la duración del video…";
  } else {
    media.alt = "Vista previa del archivo seleccionado para la historia";
    if (storyMediaStatus) {
      storyMediaStatus.textContent = "Foto lista para publicar.";
      storyMediaStatus.classList.remove("is-error");
    }
  }

  storyPreviewContent?.replaceChildren(media);
  storyPreview?.classList.remove("hidden");
  storyPublishButton?.classList.remove("hidden");
}

export function iniciarEditorHistorias() {
  openStoryTextButton?.addEventListener("click", () => {
    const willOpen = storyTextPanel?.classList.contains("hidden");
    storyTextPanel?.classList.toggle("hidden", !willOpen);
    openStoryTextButton.setAttribute("aria-expanded", String(Boolean(willOpen)));
    if (willOpen) {
      storyPublishButton?.classList.remove("hidden");
      storyText?.focus();
    } else if (!storyPreview || storyPreview.classList.contains("hidden")) {
      storyPublishButton?.classList.add("hidden");
    }
  });
  document.querySelectorAll("[data-story-background]").forEach((button) => {
    button.addEventListener("click", () => updateStoryBackground(button.dataset.storyBackground));
  });
  backgroundColorInput?.addEventListener("input", () => updateStoryBackground(backgroundColorInput.value));
  updateStoryBackground(selectedStoryBackground);
  storyText?.addEventListener("input", updateStoryCharacterCount);
  storyFileInput?.addEventListener("change", () => previewStoryFile(storyFileInput.files?.[0]));
  clearStoryMediaButton?.addEventListener("click", () => clearStoryPreview());
  storyForm?.addEventListener("submit", (event) => {
    if (!storyFileValid) {
      event.preventDefault();
      event.stopImmediatePropagation();
      storyUploadZone?.focus();
    }
  });
}
