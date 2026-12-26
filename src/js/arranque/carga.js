// Pantalla de carga: avanza sin esperar al resto de la aplicación.
(() => {
  const logo = document.querySelector(".uc-logo");
  const showLogoText = () => {
    logo.hidden = true;
    if (logo.nextElementSibling) logo.nextElementSibling.hidden = false;
  };
  if (logo?.complete && !logo.naturalWidth) showLogoText();
  logo?.addEventListener("error", showLogoText);
  const splashOverlay = document.getElementById("splashOverlay");
  const splashScreen = document.getElementById("splashScreen");
  const loadingPercent = document.getElementById("loadingPercent");
  const runner = document.getElementById("runner");
  const app = document.getElementById("app");
  if (!splashOverlay || !splashScreen || !loadingPercent || !runner || !app) return;

  const duration = 2500;
  let start = null;
  let prepDone = false;

  function animateProgress(timestamp) {
    if (!start) start = timestamp;
    const timeProgress = Math.min((timestamp - start) / duration, 1);
    const prepProgress = window.ConectaOffline ? window.ConectaOffline.progress() : 1;
    const progress = prepDone ? timeProgress : Math.min(timeProgress, prepProgress * 0.95);
    const finished = prepDone && timeProgress >= 1;
    loadingPercent.textContent = `${Math.floor(progress * 100)}%`;
    splashOverlay.style.setProperty("--progress", progress.toFixed(4));

    const maxLeft = Math.max(0, runner.parentElement.clientWidth - runner.offsetWidth);
    runner.style.left = `${maxLeft * progress}px`;

    if (!finished) {
      requestAnimationFrame(animateProgress);
      return;
    }

    app.style.display = "flex";
    splashOverlay.setAttribute("aria-busy", "false");
    splashOverlay.style.pointerEvents = "none";
    if (window.matchMedia("(max-width: 720px)").matches) {
      splashOverlay.style.setProperty("display", "none", "important");
      splashScreen.style.setProperty("display", "none", "important");
      splashOverlay.hidden = true;
      splashScreen.hidden = true;
    } else {
      splashOverlay.style.opacity = "0";
      splashScreen.style.opacity = "0";
      setTimeout(() => {
        splashOverlay.style.display = "none";
      }, 650);
      setTimeout(() => {
        splashScreen.style.display = "none";
      }, 650);
    }
  }

  const preparation = window.ConectaOffline
    ? window.ConectaOffline.prepare({ timeout: 6000 })
    : Promise.resolve(true);
  preparation
    .catch(() => {})
    .then(() => {
      prepDone = true;
    });
  requestAnimationFrame(animateProgress);
})();
