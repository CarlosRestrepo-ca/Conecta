// Animación y sonido al reaccionar.

let reactionAudioContext;
function playReactionSound() {
  try {
    reactionAudioContext ||= new (window.AudioContext || window.webkitAudioContext)();
    const context = reactionAudioContext;
    if (context.state === "suspended") context.resume();
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = "sine";
    oscillator.frequency.setValueAtTime(520, context.currentTime);
    oscillator.frequency.exponentialRampToValueAtTime(880, context.currentTime + 0.09);
    gain.gain.setValueAtTime(0.0001, context.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.12, context.currentTime + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + 0.14);
    oscillator.connect(gain).connect(context.destination);
    oscillator.start();
    oscillator.stop(context.currentTime + 0.15);
  } catch {
    // Web Audio puede estar bloqueado; la reacción sigue funcionando.
  }
}

export function iniciarEfectosReaccion() {
  document.addEventListener(
    "pointerdown",
    (event) => {
      const reactionButton = event.target.closest(".reaction-icon");
      const post = reactionButton?.closest(".post");
      if (!post) return;

      requestAnimationFrame(() => {
        const popup = post.querySelector(".reaction-popup:not(.hidden)");
        if (!popup) return;
        post.style.overflow = "visible";
        const postRect = post.getBoundingClientRect();
        const buttonRect = reactionButton.getBoundingClientRect();
        popup.style.left = `${buttonRect.left - postRect.left}px`;
        popup.style.top = `${buttonRect.bottom - postRect.top + 8}px`;
        popup.style.right = "auto";
        popup.style.bottom = "auto";
      });
    },
    true,
  );
  document.addEventListener(
    "click",
    (event) => {
      const selectedReaction = event.target.closest(".reaction-popup button");
      if (!selectedReaction) return;
      playReactionSound();
      selectedReaction.classList.remove("reaction-selected");
      void selectedReaction.offsetWidth;
      selectedReaction.classList.add("reaction-selected");

      const post = selectedReaction.closest(".post");
      if (post) {
        post.classList.remove("reaction-completed");
        void post.offsetWidth;
        post.classList.add("reaction-completed");
      }
    },
    true,
  );
}
