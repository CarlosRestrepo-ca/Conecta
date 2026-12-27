// Guarda y muestra el color de fondo de las historias de texto.
import {
  clearStoryPreview,
  getStoryTextColor,
  openStoryTextButton,
  previewStoryFile,
  selectedStoryBackground,
  storyFileInput,
  storyForm,
  storyText,
  storyTextPanel,
  storyUploadZone,
  storyViewerText,
  updateStoryBackground,
  updateStoryCharacterCount,
} from "./editor.js";

// Codifica el color elegido con caracteres Unicode invisibles para conservarlo junto al texto existente de la historia.
const colorTagStart = String.fromCodePoint(0xe0001);
const colorTagEnd = String.fromCodePoint(0xe007f);
function encodeStoryBackground(color) {
  const hex = color.slice(1).toLowerCase();
  return `${colorTagStart}${[...hex].map((char) => String.fromCodePoint(0xe0000 + char.charCodeAt(0))).join("")}${colorTagEnd}`;
}

export function readStoryBackground(text) {
  const match = text.match(/\u{e0001}([\u{e0000}-\u{e007f}]{6})\u{e007f}/u);
  if (!match) return null;
  const hex = [...match[1]].map((char) => String.fromCodePoint(char.codePointAt(0) - 0xe0000)).join("");
  return /^#[0-9a-f]{6}$/i.test(`#${hex}`) ? { color: `#${hex}`, marker: match[0] } : null;
}

let storyViewerObserver;
function applyTextStoryBackground() {
  if (!storyViewerText) return;
  const currentText = storyViewerText.textContent || "";
  const result = readStoryBackground(currentText);
  const viewer = storyViewerText.closest(".story-viewer-content");
  if (!viewer) return;
  if (!result) {
    viewer.classList.remove("story-text-background");
    viewer.style.removeProperty("--story-background");
    storyViewerText.style.removeProperty("color");
    storyViewerText.style.removeProperty("text-shadow");
    return;
  }

  storyViewerObserver?.disconnect();
  storyViewerText.textContent = currentText.replace(result.marker, "").trimEnd();
  viewer.classList.add("story-text-background");
  viewer.style.setProperty("--story-background", result.color);
  const textColor = getStoryTextColor(result.color);
  storyViewerText.style.color = textColor;
  storyViewerText.style.textShadow = textColor === "#ffffff" ? "0 2px 12px rgba(0,0,0,.2)" : "none";
  storyViewerObserver?.observe(storyViewerText, { childList: true, characterData: true, subtree: true });
}

export function iniciarFondoTexto() {
  storyForm?.addEventListener(
    "submit",
    () => {
      const isTextOnly =
        !storyFileInput?.files?.length &&
        !storyTextPanel?.classList.contains("hidden") &&
        storyText?.value.trim();
      if (!isTextOnly || !storyText) return;
      const originalText = storyText.value;
      const decoratedText = `${originalText}\n${encodeStoryBackground(selectedStoryBackground)}`;
      storyText.value = decoratedText;
      setTimeout(() => {
        if (storyText.value === decoratedText) storyText.value = originalText;
        updateStoryCharacterCount();
      }, 0);
    },
    true,
  );
  if (storyViewerText) {
    storyViewerObserver = new MutationObserver(applyTextStoryBackground);
    storyViewerObserver.observe(storyViewerText, {
      childList: true,
      characterData: true,
      subtree: true,
    });
  }
  storyForm?.addEventListener("reset", () => {
    setTimeout(() => {
      storyTextPanel?.classList.add("hidden");
      openStoryTextButton?.setAttribute("aria-expanded", "false");
      clearStoryPreview();
      updateStoryBackground("#2176ff");
      updateStoryCharacterCount();
    }, 0);
  });
  storyUploadZone?.addEventListener("keydown", (event) => {
    if (event.target === storyFileInput || !["Enter", " "].includes(event.key)) return;
    event.preventDefault();
    storyFileInput?.click();
  });
  storyUploadZone?.addEventListener("dragover", (event) => {
    event.preventDefault();
    storyUploadZone.classList.add("is-dragging");
  });
  storyUploadZone?.addEventListener("dragleave", () => storyUploadZone.classList.remove("is-dragging"));
  storyUploadZone?.addEventListener("drop", (event) => {
    event.preventDefault();
    storyUploadZone.classList.remove("is-dragging");
    const file = event.dataTransfer?.files?.[0];
    if (!file || !storyFileInput) return;
    const transfer = new DataTransfer();
    transfer.items.add(file);
    storyFileInput.files = transfer.files;
    previewStoryFile(file);
  });
  updateStoryCharacterCount();
}
