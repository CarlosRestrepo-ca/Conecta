// Menú para elegir el tipo de historia.

export function iniciarMenuEditorHistorias() {
  const panel = document.getElementById("storyComposerPanel");
  const form = document.getElementById("storyForm");
  if (!panel || !form) return;

  const getTrigger = () => document.querySelector("#storiesTray > .story-add-card");
  const isOpen = () => !panel.classList.contains("hidden");
  let pointerStartedInside = false;

  function closeMenu({ focusTrigger = false } = {}) {
    if (!isOpen()) return;
    panel.classList.add("hidden");
    const trigger = getTrigger();
    trigger?.setAttribute("aria-expanded", "false");
    if (focusTrigger) trigger?.focus();
  }

  // Botón de cierre discreto en la esquina superior derecha.
  const closeButton = document.createElement("button");
  closeButton.type = "button";
  closeButton.className = "story-menu-close";
  closeButton.innerHTML =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>';
  closeButton.title = "Cerrar";
  closeButton.setAttribute("aria-label", "Cerrar menú de historias");
  closeButton.addEventListener("click", () => closeMenu({ focusTrigger: true }));
  panel.prepend(closeButton);

  // Al publicar, campus-features.js reinicia el formulario: aprovechamos ese evento para cerrar el menú.
  form.addEventListener("reset", () => setTimeout(() => closeMenu(), 0));

  // Registra dónde empezó el gesto para no cerrar si el usuario arrastra desde dentro del menú.
  document.addEventListener(
    "pointerdown",
    (event) => {
      pointerStartedInside = event.composedPath().includes(panel);
    },
    true,
  );

  // Usa click (no pointerdown) para que un gesto de desplazamiento en el feed no cierre el menú.
  document.addEventListener(
    "click",
    (event) => {
      const startedInside = pointerStartedInside;
      pointerStartedInside = false;
      if (!isOpen() || startedInside) return;
      const path = event.composedPath();
      const trigger = getTrigger();
      if (path.includes(panel) || (trigger && path.includes(trigger))) return;
      // El toque fuera solo cierra la ventana; no activa lo que hay detrás.
      event.preventDefault();
      event.stopPropagation();
      closeMenu();
    },
    true,
  );

  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || !isOpen()) return;
    // Si hay un visor de historias o una galería abiertos, Escape les corresponde a ellos.
    if (document.querySelector("#storyViewer:not(.hidden), #imageLightbox:not(.hidden)")) return;
    event.preventDefault();
    closeMenu({ focusTrigger: true });
  });
}
