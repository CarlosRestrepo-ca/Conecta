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

export function showAcademicPortals() {
  const portalLinkStyle =
    "display:block;margin:12px 0;padding:16px;border-radius:14px;color:#fff;text-decoration:none;font-weight:700;text-align:center;box-shadow:0 8px 18px rgba(20,40,70,.16);";
  openSettingsDetail(
    "Portales académicos",
    `<p>Selecciona el portal al que deseas ingresar:</p><a href="https://sima.unicartagena.edu.co/" target="_blank" rel="noopener noreferrer" style="${portalLinkStyle}background:#2176ff;">Acceso a SIMA</a><a href="https://sma.unicartagena.edu.co:8443/Smaix12/vista/mainMenu.jsp#" target="_blank" rel="noopener noreferrer" style="${portalLinkStyle}background:#15966b;">Acceso a SMA</a><a href="https://ingles.unicartagena.edu.co/login/index.php" target="_blank" rel="noopener noreferrer" style="${portalLinkStyle}background:#8b52c7;">Acceso a SIMA INGLÉS</a><a href="https://unicartagena.edu.co/biblioteca" target="_blank" rel="noopener noreferrer" style="${portalLinkStyle}background:#e67e22;">Biblioteca Virtual - UDC</a>`,
  );
}
