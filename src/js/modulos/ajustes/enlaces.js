// Invitar amistades y accesos a los portales académicos.
import { openSettingsDetail } from "./detalle.js";

export async function showInviteSettings() {
  const inviteUrl = new URL(window.location.href);
  inviteUrl.hash = "registro";
  openSettingsDetail(
    "Invitar amigo",
    `<p>Comparte este enlace para invitar a otras personas a registrarse en CONECTA.</p><div class="settings-copy-row"><input id="inviteUrl" readonly value="${inviteUrl.toString()}"><button class="settings-action" id="copyInviteUrl" type="button">Copiar</button></div><button class="settings-action" id="shareInviteUrl" type="button">Compartir enlace</button>`,
  );
  document.getElementById("copyInviteUrl").onclick = async () => {
    try {
      await navigator.clipboard.writeText(inviteUrl.toString());
      alert("Enlace copiado.");
    } catch {
      alert("No se pudo copiar el enlace.");
    }
  };
  document.getElementById("shareInviteUrl").onclick = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: "Únete a CONECTA",
          text: "Te invito a registrarte en CONECTA",
          url: inviteUrl.toString(),
        });
      } catch {}
    } else document.getElementById("copyInviteUrl").click();
  };
}

const PORTALES = [
  ["SIMA", "Aulas virtuales", "https://sima.unicartagena.edu.co/", "#2467d6"],
  [
    "SMA",
    "Sistema de matrícula académica",
    "https://sma.unicartagena.edu.co:8443/Smaix12/vista/mainMenu.jsp#",
    "#1f9d55",
  ],
  ["SIMA Inglés", "Cursos de inglés", "https://ingles.unicartagena.edu.co/login/index.php", "#7a4fd0"],
  ["Biblioteca", "Biblioteca virtual de la universidad", "https://unicartagena.edu.co/biblioteca", "#c2701a"],
];

export function showAcademicPortals() {
  const icon =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M13 5h6v6M19 5l-8.5 8.5M17 14v5H5V7h5"/></svg>';
  openSettingsDetail(
    "Portales académicos",
    `<p>Selecciona el portal al que deseas ingresar:</p>${PORTALES.map(
      ([name, description, url, color]) =>
        `<a class="aj-opcion" href="${url}" target="_blank" rel="noopener noreferrer"><span class="aj-icono" style="--c:${color}" aria-hidden="true">${icon}</span><span class="aj-texto"><b>${name}</b><span>${description}</span></span></a>`,
    ).join("")}`,
  );
}
