// Políticas de privacidad en español e inglés.
import { elements } from "../../nucleo/elementos.js";
import { openSettingsDetail } from "./detalle.js";

// Versión completa en inglés de las Políticas de privacidad (se usa cuando el idioma es inglés).
const privacyPolicyEnglishHTML = `
  <div class="privacy-policy-content">
    <header class="privacy-policy-header">
      <div class="privacy-policy-heading">
        <span class="privacy-policy-shield" aria-hidden="true">🛡️</span>
        <div><p class="privacy-policy-eyebrow">CONECTA · TRANSPARENCY AND CONTROL</p><h2>Your privacy matters</h2><p class="privacy-policy-intro">Learn what information we use and how you can manage your data.</p></div>
      </div>
      <span class="privacy-policy-version">Informational policy · Version 1.0</span>
      <nav class="privacy-policy-nav" aria-label="Privacy index">
        <a href="#privacy-data">Data</a><a href="#privacy-content">Content</a><a href="#privacy-rights">Your rights</a><a href="#privacy-security">Security</a><a href="#privacy-contact">Contact</a>
      </nav>
    </header>
    <div class="privacy-policy-sections">
      <section class="privacy-card" id="privacy-data"><span class="privacy-card-icon" aria-hidden="true">👤</span><div><h3>Data we collect and visibility</h3><p>We use your account and profile data, such as name, email, date of birth, marital status and photo, to identify you and provide CONECTA features. The visibility of your date of birth, marital status and email is controlled from <strong>Settings → Account privacy</strong>. Information marked as private is not shown to other people; visibility to friends depends on the option you choose.</p></div></section>
      <section class="privacy-card" id="privacy-content"><span class="privacy-card-icon" aria-hidden="true">💬</span><div><h3>Use and storage of content</h3><p>Posts, comments, messages, images, audio and other files are stored or processed so you can use the service and share them according to the available features and the privacy you select. <strong>CONECTA does not sell your personal data to third parties.</strong> Avoid sharing sensitive information in spaces or conversations you do not control.</p></div></section>
      <section class="privacy-card" id="privacy-rights"><span class="privacy-card-icon" aria-hidden="true">🧭</span><div><h3>Your rights and data control (ARCO)</h3><p>You can request access to your data, its update or correction, and the deletion of your account and associated information. You can also ask for a copy or export of your data; availability and format will be confirmed when the request is handled. To start the process, use the support channel listed below. Some preferences and profile data can also be managed from Settings.</p></div></section>
      <section class="privacy-card" id="privacy-security"><span class="privacy-card-icon" aria-hidden="true">🔐</span><div><h3>Security and local storage</h3><p>We apply controls and infrastructure services to protect your account and data, although no system can guarantee absolute security. Your browser may store preferences such as theme or language and data for certain features so they are available on your device. You can clear that data from your browser settings; doing so may remove some preferences or local information. CONECTA does not need advertising cookies to sell or profile your data.</p></div></section>
      <section class="privacy-card privacy-contact-card" id="privacy-contact"><span class="privacy-card-icon" aria-hidden="true">✉️</span><div><h3>Contact and support</h3><p>If you have questions or want to exercise your rights over your data, contact the support team. Include the email of your account and describe your request; do not send your password.</p><a class="privacy-contact-link" href="https://wa.me/573145033938?text=Hello%2C%20I%20have%20a%20privacy%20question%20about%20CONECTA" target="_blank" rel="noopener noreferrer">Contact support on WhatsApp <span aria-hidden="true">↗</span></a></div></section>
      <p class="privacy-policy-footnote">This information explains CONECTA's general privacy practices. Available features may change with service updates.</p>
    </div>
  </div>`;

export function iniciarPoliticas() {
  elements.btnPrivacyPolicies.onclick = () =>
    openSettingsDetail(
      "Políticas de privacidad",
      (localStorage.getItem("appLanguage") || "es") === "en"
        ? privacyPolicyEnglishHTML
        : `
  <div class="privacy-policy-content">
    <header class="privacy-policy-header">
      <div class="privacy-policy-heading">
        <span class="privacy-policy-shield" aria-hidden="true">🛡️</span>
        <div><p class="privacy-policy-eyebrow">CONECTA · TRANSPARENCIA Y CONTROL</p><h2>Tu privacidad importa</h2><p class="privacy-policy-intro">Conoce qué información usamos y cómo puedes gestionar tus datos.</p></div>
      </div>
      <span class="privacy-policy-version">Política informativa · Versión 1.0</span>
      <nav class="privacy-policy-nav" aria-label="Índice de privacidad">
        <a href="#privacy-data">Datos</a><a href="#privacy-content">Contenido</a><a href="#privacy-rights">Tus derechos</a><a href="#privacy-security">Seguridad</a><a href="#privacy-contact">Contacto</a>
      </nav>
    </header>
    <div class="privacy-policy-sections">
      <section class="privacy-card" id="privacy-data"><span class="privacy-card-icon" aria-hidden="true">👤</span><div><h3>Datos que recopilamos y visibilidad</h3><p>Usamos los datos de tu cuenta y perfil —como nombre, correo, fecha de nacimiento, estado civil y foto— para identificarte y ofrecer las funciones de CONECTA. La visibilidad de la fecha de nacimiento, el estado civil y el correo se controla desde <strong>Ajustes → Privacidad de la cuenta</strong>. La información marcada como privada no se muestra a otras personas; la visibilidad entre amigos depende de la opción que elijas.</p></div></section>
      <section class="privacy-card" id="privacy-content"><span class="privacy-card-icon" aria-hidden="true">💬</span><div><h3>Uso y almacenamiento del contenido</h3><p>Las publicaciones, comentarios, mensajes, imágenes, audios y demás archivos se almacenan o procesan para que puedas usar el servicio y compartirlos según las funciones disponibles y la privacidad seleccionada. <strong>CONECTA no vende tus datos personales a terceros.</strong> Evita compartir información sensible en espacios o conversaciones que no controles.</p></div></section>
      <section class="privacy-card" id="privacy-rights"><span class="privacy-card-icon" aria-hidden="true">🧭</span><div><h3>Tus derechos y control de datos (ARCO)</h3><p>Puedes solicitar acceso a tus datos, su actualización o rectificación y la eliminación de tu cuenta e información asociada. También puedes pedir una copia o exportación de los datos; la disponibilidad y el formato se confirmarán al atender la solicitud. Para iniciar el proceso, usa el canal de asistencia indicado abajo. Algunas preferencias y datos del perfil también se gestionan desde Ajustes.</p></div></section>
      <section class="privacy-card" id="privacy-security"><span class="privacy-card-icon" aria-hidden="true">🔐</span><div><h3>Seguridad y almacenamiento local</h3><p>Aplicamos controles y servicios de infraestructura para proteger la cuenta y los datos, aunque ningún sistema puede garantizar seguridad absoluta. El navegador puede guardar localmente preferencias como el tema o el idioma y datos de ciertas funciones para que estén disponibles en tu dispositivo. Puedes borrar esos datos desde la configuración del navegador; al hacerlo, algunas preferencias o información local podrían perderse. CONECTA no necesita cookies publicitarias para vender o perfilar tus datos.</p></div></section>
      <section class="privacy-card privacy-contact-card" id="privacy-contact"><span class="privacy-card-icon" aria-hidden="true">✉️</span><div><h3>Contacto y asistencia</h3><p>Si tienes preguntas o quieres ejercer tus derechos sobre tus datos, comunícate con el equipo de asistencia. Incluye el correo de tu cuenta y describe tu solicitud; no envíes tu contraseña.</p><a class="privacy-contact-link" href="https://wa.me/573145033938?text=Hola%2C%20tengo%20una%20consulta%20sobre%20privacidad%20en%20CONECTA" target="_blank" rel="noopener noreferrer">Contactar asistencia por WhatsApp <span aria-hidden="true">↗</span></a></div></section>
      <p class="privacy-policy-footnote">Esta información explica las prácticas generales de privacidad de CONECTA. Las funciones disponibles pueden cambiar con las actualizaciones del servicio.</p>
    </div>
  </div>`,
    );
}
