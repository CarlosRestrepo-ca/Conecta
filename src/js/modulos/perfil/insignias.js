// Nombre visible e insignia de cuenta verificada.

const verifiedIconUrl = "https://uploads.onecompiler.io/448k9pkeq/448kbzjkm/verificar%20(1).png";
const verifiedNames = new Set(["Carlos Restrepo", "La oya activo"]);
export const verificationNotice = document.createElement("div");
let verificationNoticeTimer;
let verificationNoticeTrigger;
export function closeVerificationNotice() {
  verificationNotice.hidden = true;
  window.clearTimeout(verificationNoticeTimer);
  if (verificationNoticeTrigger?.isConnected) verificationNoticeTrigger.focus();
}

function openVerificationNotice(trigger) {
  verificationNoticeTrigger = trigger;
  verificationNotice.hidden = false;
  window.clearTimeout(verificationNoticeTimer);
  verificationNotice.querySelector(".verification-notice-close").focus();
  verificationNoticeTimer = window.setTimeout(closeVerificationNotice, 15000);
}

function isVerifiedName(name) {
  return verifiedNames.has(String(name || "").trim());
}

export function renderDisplayName(container, name) {
  const safeName = String(name || "Desconocido").trim() || "Desconocido";
  container.textContent = safeName;
  container.dataset.displayName = safeName;
  if (isVerifiedName(safeName)) {
    const icon = document.createElement("img");
    icon.className = "verified-icon";
    icon.src = verifiedIconUrl;
    icon.alt = "Verificado";
    icon.title = "Usuario verificado";
    icon.setAttribute("aria-label", "Más información sobre la insignia de verificación");
    icon.setAttribute("role", "button");
    icon.setAttribute("tabindex", "0");
    icon.title = "Más información sobre la insignia de verificación";
    container.appendChild(icon);
  }
  // Insignia de tutor verificado (tutor-verification.js); se actualiza en tiempo real.
  if (window.isTutorVerifiedName?.(safeName) && window.createTutorBadge) {
    container.appendChild(window.createTutorBadge());
  }
}

export function iniciarInsignias() {
  verificationNotice.className = "verification-notice-overlay";
  verificationNotice.hidden = true;
  verificationNotice.innerHTML = `
  <section class="verification-notice" role="dialog" aria-modal="true" aria-labelledby="verificationNoticeTitle" aria-describedby="verificationNoticeMessage">
    <div class="verification-notice-icon" aria-hidden="true">✓</div>
    <h2 id="verificationNoticeTitle">Insignia de verificación</h2>
    <p id="verificationNoticeMessage">Esta insignia de verificación está reservada para miembros especiales de la comunidad. Si deseas obtenerla, comunícate con el equipo de asistencia.</p>
    <button type="button" class="verification-notice-close">Cerrar</button>
  </section>`;
  document.body.appendChild(verificationNotice);
  verificationNotice
    .querySelector(".verification-notice-close")
    .addEventListener("click", closeVerificationNotice);
  document.addEventListener(
    "click",
    (event) => {
      const icon = event.target.closest?.(".verified-icon");
      if (!icon) return;
      event.preventDefault();
      event.stopPropagation();
      openVerificationNotice(icon);
    },
    true,
  );
  document.addEventListener(
    "keydown",
    (event) => {
      if (event.target.matches?.(".verified-icon") && (event.key === "Enter" || event.key === " ")) {
        event.preventDefault();
        event.stopPropagation();
        openVerificationNotice(event.target);
      } else if (!verificationNotice.hidden && event.key === "Escape") {
        closeVerificationNotice();
      }
    },
    true,
  );
}
