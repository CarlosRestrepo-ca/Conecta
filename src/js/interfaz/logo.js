// Logo principal y su contador de avisos.

const officialLogoUrl = "https://uploads.onecompiler.io/448k9pkeq/448kbzjkm/CONECTA%20-%20Nuevo%20logo.png";
const officialLogo = document.getElementById("logoConecta");
export function updateLogoBadge() {
  const badge = document.getElementById("logoBadge");
  if (!badge) return;
  badge.style.display = "none";
}

export function iniciarLogo() {
  if (officialLogo) {
    officialLogo.addEventListener("click", () => {
      if (officialLogo.src === officialLogoUrl) {
        location.reload();
      }
    });
  }
}
