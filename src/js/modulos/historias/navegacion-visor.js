// Controles para pasar entre las historias de una misma persona.
import { agrupacionState, orderedStoryGroups } from "./agrupacion.js";

function storyViewerNavigationScope(viewer) {
  return (
    viewer?.closest(".story-viewer") || viewer?.closest("[role='dialog'], [aria-modal='true']") || viewer
  );
}

function restoreNativeStoryNavigation(viewer) {
  storyViewerNavigationScope(viewer)
    ?.querySelectorAll("[data-story-native-navigation-hidden]")
    .forEach((control) => {
      const display = control.dataset.storyOriginalDisplay || "";
      const priority = control.dataset.storyOriginalDisplayPriority || "";
      if (display) control.style.setProperty("display", display, priority);
      else control.style.removeProperty("display");
      delete control.dataset.storyNativeNavigationHidden;
      delete control.dataset.storyOriginalDisplay;
      delete control.dataset.storyOriginalDisplayPriority;
    });
}

function hideNativeStoryNavigation(viewer) {
  const scope = storyViewerNavigationScope(viewer);
  scope?.querySelectorAll("button, [role='button'], a").forEach((control) => {
    if (control.closest(".story-group-nav")) return;
    const label = `${control.getAttribute("aria-label") || ""} ${control.title || ""} ${control.id || ""} ${control.className || ""} ${control.textContent || ""}`;
    const isNativeStoryArrow = ["storyViewerPrev", "storyViewerNext"].includes(control.id);
    if (
      !isNativeStoryArrow &&
      !/(anterior|siguiente|retroced|avanz|\bprev(?:ious)?\b|\bnext\b|\bforward\b|[‹›←→❮❯⟨⟩⟵⟶])/i.test(label)
    )
      return;
    if (!("storyNativeNavigationHidden" in control.dataset)) {
      control.dataset.storyOriginalDisplay = control.style.getPropertyValue("display");
      control.dataset.storyOriginalDisplayPriority = control.style.getPropertyPriority("display");
      control.dataset.storyNativeNavigationHidden = "true";
    }
    control.style.setProperty("display", "none", "important");
  });
}

function closeStoryViewer() {
  const viewer = document.querySelector(".story-viewer-content");
  if (!viewer) {
    agrupacionState.activeStoryGroup = null;
    return;
  }
  restoreNativeStoryNavigation(viewer);
  viewer.querySelectorAll(":scope > .story-group-nav").forEach((controls) => controls.remove());
  viewer.classList.remove("story-group-viewer");

  const modal = viewer.parentElement?.closest(
    '[role="dialog"], [aria-modal="true"], [id*="storyViewer" i], [class*="story-viewer" i]',
  );
  const closeButton =
    modal &&
    [...modal.querySelectorAll("button")].find((button) =>
      /cerrar|close|×|✕|✖/i.test(
        `${button.getAttribute("aria-label") || ""} ${button.title || ""} ${button.textContent || ""}`,
      ),
    );
  if (closeButton) {
    closeButton.click();
  } else {
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    if (modal) {
      modal.classList.add("hidden");
      modal.setAttribute("aria-hidden", "true");
    }
  }

  agrupacionState.activeStoryGroup = null;
  agrupacionState.storyViewerContentObserver?.disconnect();
  agrupacionState.observedStoryViewer = null;
}

export function refreshStoryViewerControls() {
  const viewer = document.querySelector(".story-viewer-content");
  if (!viewer || !agrupacionState.activeStoryGroup) return;
  viewer.classList.add("story-group-viewer");
  hideNativeStoryNavigation(viewer);

  let controls = viewer.querySelector(".story-group-nav");
  viewer.querySelectorAll(".story-group-nav").forEach((candidate) => {
    if (candidate !== controls) candidate.remove();
  });
  if (controls && controls.parentElement !== viewer) viewer.appendChild(controls);

  if (!controls) {
    controls = document.createElement("div");
    controls.className = "story-group-nav";
    controls.setAttribute("aria-label", "Navegación de historias");
    const previousButton = document.createElement("button");
    previousButton.type = "button";
    previousButton.className = "story-group-nav-button story-group-previous";
    previousButton.textContent = "‹";
    previousButton.setAttribute("aria-label", "Historia anterior");
    const progressLabel = document.createElement("span");
    progressLabel.className = "story-group-progress";
    progressLabel.setAttribute("aria-live", "polite");
    const nextButton = document.createElement("button");
    nextButton.type = "button";
    nextButton.className = "story-group-nav-button story-group-next";
    nextButton.textContent = "›";
    nextButton.setAttribute("aria-label", "Historia siguiente");

    const navigate = (step) => {
      if (!agrupacionState.activeStoryGroup || !orderedStoryGroups.length) return;
      const currentGroupIndex = orderedStoryGroups.findIndex(
        (group) => group.identity === agrupacionState.activeStoryGroup.identity,
      );
      if (currentGroupIndex < 0) return;
      let targetGroupIndex = currentGroupIndex;
      let targetStoryIndex = agrupacionState.activeStoryGroup.index + step;

      if (targetStoryIndex >= agrupacionState.activeStoryGroup.cards.length) {
        if (currentGroupIndex === orderedStoryGroups.length - 1) {
          closeStoryViewer();
          return;
        }
        targetGroupIndex = currentGroupIndex + 1;
        targetStoryIndex = 0;
      } else if (targetStoryIndex < 0) {
        targetGroupIndex = (currentGroupIndex - 1 + orderedStoryGroups.length) % orderedStoryGroups.length;
        targetStoryIndex = orderedStoryGroups[targetGroupIndex].cards.length - 1;
      }

      orderedStoryGroups[targetGroupIndex].cards[targetStoryIndex]?.click();
      window.setTimeout(refreshStoryViewerControls, 0);
    };
    previousButton.addEventListener("click", (event) => {
      event.stopPropagation();
      navigate(-1);
    });
    nextButton.addEventListener("click", (event) => {
      event.stopPropagation();
      navigate(1);
    });
    controls.append(previousButton, progressLabel, nextButton);
    viewer.appendChild(controls);
  }

  [".story-group-previous", ".story-group-progress", ".story-group-next"].forEach((selector) => {
    [...controls.querySelectorAll(selector)].slice(1).forEach((duplicate) => duplicate.remove());
  });
  const previous = controls.querySelector(".story-group-previous");
  const progress = controls.querySelector(".story-group-progress");
  const next = controls.querySelector(".story-group-next");
  const total = agrupacionState.activeStoryGroup.cards.length;
  const progressText = `${agrupacionState.activeStoryGroup.index + 1} / ${total}`;
  if (progress && progress.textContent !== progressText) progress.textContent = progressText;
  const allStoriesCount = orderedStoryGroups.reduce((count, group) => count + group.cards.length, 0);
  if (previous) previous.disabled = allStoriesCount < 2;
  if (next) next.disabled = allStoriesCount < 2;
}

export function observeStoryViewer() {
  const viewer = document.querySelector(".story-viewer-content");
  if (!viewer || viewer === agrupacionState.observedStoryViewer) return;
  agrupacionState.storyViewerContentObserver?.disconnect();
  agrupacionState.observedStoryViewer = viewer;
  agrupacionState.storyViewerContentObserver = new MutationObserver(() => {
    if (agrupacionState.activeStoryGroup) refreshStoryViewerControls();
  });
  agrupacionState.storyViewerContentObserver.observe(viewer, { childList: true, subtree: true });
}
