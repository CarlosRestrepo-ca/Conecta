// Aplica el idioma elegido a la página, también al contenido nuevo.
import { renderTermsContent } from "../modulos/cuenta/terminos.js";
import { socialTranslations } from "./traducciones-social.js";
import { settingsTranslations, translations } from "./traducciones.js";

// Busca la traducción exacta o dinámica de un texto de interfaz sin traducir contenido escrito por usuarios.
export function translateText(value) {
  const text = String(value ?? "");
  const trimmed = text.trim();
  if (!trimmed) return value;

  // Las entradas exactas (p. ej. "Nombre completo:") van primero; si no, el patrón genérico de "Texto:" las dejaba en español.
  const exactFirst = translations[trimmed] || settingsTranslations[trimmed] || socialTranslations[trimmed];
  if (exactFirst) return text.replace(trimmed, exactFirst);

  // Traduce también frases dinámicas frecuentes sin modificar el contenido escrito por usuarios.

  const dynamicTranslations = [
    [/^Tú:\s*/, "You: "],
    [/^Para (.+)$/, "To $1"],
    [/^De (.+)$/, "From $1"],
    [/^Próximo:\s*/, "Next: "],
    [/^Próximos 3 días:\s*/, "Next 3 days: "],
    [/^Hoy celebra (.+)$/, "$1's birthday is today"],
    [/^(.+) celebra hoy$/, "$1's birthday is today"],
    [/^🎂 (.+) cumple años en (\d+) días \((.+)\)\.$/, "🎂 $1's birthday is in $2 days ($3)."],
    [/^🎂 (.+) cumple años mañana \((.+)\)\.$/, "🎂 $1's birthday is tomorrow ($2)."],
    [/^🎂 (.+) te envió una carta de cumpleaños\.?$/, "🎂 $1 sent you a birthday card."],
    [/^Felicitar a (.+)$/, "Congratulate $1"],
    [/^en (\d+) día$/, "in $1 day"],
    [/^en (\d+) días$/, "in $1 days"],
    [/^Respondiendo a (.+)$/, "Replying to $1"],
    [/^↳ Respuesta a (.+)$/, "↳ Reply to $1"],
    [/^(.+) reaccionó con (.+) a tu publicación\.$/, "$1 reacted with $2 to your post."],
    [/^(.+) comentó en tu publicación: (.+)$/, "$1 commented on your post: $2"],
    [/^(.+) ha respondido a tu comentario: (.+)$/, "$1 replied to your comment: $2"],
    [/^(.+) te envió una solicitud de amistad\.$/, "$1 sent you a friend request."],
    [/^No se pudieron cargar historias: (.*)$/, "Could not load stories: $1"],
    [/^No se pudieron cargar grupos: (.*)$/, "Could not load groups: $1"],
    [/^No se pudieron cargar eventos: (.*)$/, "Could not load events: $1"],
    [/^No se pudo cargar el chat: (.*)$/, "Could not load the chat: $1"],
    [/^No se pudo enviar el mensaje: (.*)$/, "Could not send the message: $1"],
    [/^No se pudo (.+):\s*(.*)$/, "Could not $1: $2"],
    [/^Error guardando perfil:\s*(.*)$/, "Error saving profile: $1"],
    [/^Error (.+):\s*(.*)$/, "Error $1: $2"],
    [/^Debes iniciar sesión(.+)$/, "You must log in$1"],
    [/^Opción (\d+)$/, "Option $1"],
    [/^Cierra en (\d+) h$/, "Closes in $1 h"],
    [/^Cierra en (\d+) días?$/, "Closes in $1 days"],
    [/^(\d+) comentarios$/, "$1 comments"],
    [/^Ver los (\d+) comentarios$/, "View all $1 comments"],
    [/^(\d+) vistas$/, "$1 views"],
    [/^Imágenes \((\d+)\)$/, "Images ($1)"],
    [/^Archivos \((\d+)\)$/, "Files ($1)"],
    [/^Enlaces \((\d+)\)$/, "Links ($1)"],
    [/^(\d+) votos?$/, "$1 votes"],
    [/^(\d+) interacciones?$/, "$1 interactions"],
    [/^(\d+) integrantes?$/, "$1 members"],
    [/^Paso (\d) de (\d)$/, "Step $1 of $2"],
    [/^(\d+) de (\d+) integrantes$/, "$1 of $2 members"],
    [/^Faltan? (\d+) para el mínimo$/, "$1 more to reach the minimum"],
    [/^Creada por (.+)$/, "Created by $1"],
    [/^Chat grupal · (\d+) integrantes$/, "Group chat · $1 members"],
    [/^Carrera: (.+) · Semestre: (.+) · (\d+) integrantes$/, "Career: $1 · Semester: $2 · $3 members"],
    [/^¿Eliminar (.+)\?$/, "Delete $1?"],
    [/^(.+):\s*$/, "$1: "],
    [/^@(.+)$/, "@$1"],
  ];
  for (const [pattern, replacement] of dynamicTranslations) {
    if (pattern.test(trimmed)) return text.replace(trimmed, trimmed.replace(pattern, replacement));
  }
  const exactTranslation = translations[trimmed] || settingsTranslations[trimmed];
  if (exactTranslation) return text.replace(trimmed, exactTranslation);

  // Si el texto empieza o termina con emojis o símbolos (🔒, ⚙️, 🤝…), traduce solo la parte textual.
  const coreText = trimmed.replace(/^[^\p{L}\p{N}]+/u, "").replace(/[^\p{L}\p{N}]+$/u, "");
  const coreTranslation = coreText && (translations[coreText] || settingsTranslations[coreText]);
  if (coreTranslation) return text.replace(coreText, coreTranslation);

  // Traduce fragmentos de textos largos pertenecientes a la interfaz, como el manual y los términos.
  const phraseTranslations = [
    ["Al acceder y utilizar la plataforma", "By accessing and using the platform"],
    ["el usuario acepta", "the user accepts"],
    ["los presentes términos y condiciones", "these terms and conditions"],
    ["que rigen el uso de esta red social", "that govern the use of this social network"],
    ["CONECTA está diseñada como", "CONECTA is designed as"],
    [
      "destinado a facilitar la comunicación en tiempo real",
      "intended to facilitate real-time communication",
    ],
    ["permitiendo a los usuarios establecer vínculos", "allowing users to build connections"],
    ["mediante la creación de redes de amigos", "by creating friend networks"],
    ["el intercambio de mensajes instantáneos", "exchanging instant messages"],
    [
      "y la publicación de contenido multimedia e interacciones sociales",
      "and sharing multimedia content and social interactions",
    ],
    [
      "En cumplimiento con las normativas vigentes de protección de datos personales",
      "In compliance with current personal data protection regulations",
    ],
    ["la plataforma se compromete a tratar", "the platform commits to handling"],
    [
      "bajo los más estrictos principios de seguridad, confidencialidad y transparencia",
      "under the strictest principles of security, confidentiality, and transparency",
    ],
    [
      "El usuario reconoce que es el único responsable",
      "The user acknowledges that they are solely responsible",
    ],
    [
      "La plataforma se reserva el derecho de moderar el contenido",
      "The platform reserves the right to moderate content",
    ],
    ["para asegurar un ambiente seguro", "to ensure a safe environment"],
    ["Bienvenido a", "Welcome to"],
    ["Aquí puedes:", "Here you can:"],
    [
      "Publicar mensajes, fotos e imágenes en el inicio.",
      "Post messages, photos, and images on the home page.",
    ],
    ["Ver, reaccionar y comentar publicaciones.", "View, react to, and comment on posts."],
    ["Buscar y agregar amigos.", "Search for and add friends."],
    [
      "Chatear con amigos en tiempo real (textos - audios).",
      "Chat with friends in real time (text and audio).",
    ],
    [
      "Ver notificaciones de distintas actividades en tiempo real.",
      "View notifications about different activities in real time.",
    ],
    ["Gestionar tu perfil, foto e información.", "Manage your profile, photo, and information."],
    ["Alternar entre modo oscuro y claro.", "Switch between dark and light mode."],
    ["Nueva Red social Web.", "New social web network."],
  ];
  return phraseTranslations.reduce((result, [spanish, english]) => result.replaceAll(spanish, english), text);
}

// Guarda los textos originales en memoria para restaurar el español sin recargar la página.
const languageOriginalText = new WeakMap();
const languageLastText = new WeakMap();
const languageOriginalAttributes = new WeakMap();
const languageLastAttributes = new WeakMap();
let isApplyingLanguage = false;
function shouldTranslateNode(node) {
  const parent = node.parentElement;
  return (
    Boolean(parent) &&
    !parent.closest(
      "script, style, textarea, [data-no-translate], .post-text, .message, .comment-text, .group-chat-message-text, .group-chat-author, .story-thumbnail-author, .story-viewer-viewer-row, .story-text-preview, #storyViewerText, .terms-panel",
    ) &&
    !parent.closest("input")
  );
}

function translateTextNode(textNode, language) {
  if (!shouldTranslateNode(textNode) || !textNode.nodeValue.trim()) return;
  const current = textNode.nodeValue;
  if (!languageOriginalText.has(textNode)) languageOriginalText.set(textNode, current);
  else if (languageLastText.has(textNode) && current !== languageLastText.get(textNode))
    languageOriginalText.set(textNode, current);
  const original = languageOriginalText.get(textNode);
  const translated = language === "en" ? translateText(original) : original;
  languageLastText.set(textNode, translated);
  if (current !== translated) textNode.nodeValue = translated;
}

function translateElementText(element, language) {
  if (!element || element.closest("script, style, textarea, [data-no-translate]")) return;
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  let node;
  while ((node = walker.nextNode())) translateTextNode(node, language);
}

function translateElementAttribute(element, attribute, language) {
  if (!element.hasAttribute(attribute)) return;
  if (!languageOriginalAttributes.has(element)) languageOriginalAttributes.set(element, {});
  if (!languageLastAttributes.has(element)) languageLastAttributes.set(element, {});
  const originals = languageOriginalAttributes.get(element);
  const last = languageLastAttributes.get(element);
  const current = element.getAttribute(attribute);
  if (!(attribute in originals)) originals[attribute] = current;
  else if (attribute in last && current !== last[attribute]) originals[attribute] = current;
  const translated = language === "en" ? translateText(originals[attribute]) : originals[attribute];
  last[attribute] = translated;
  if (current !== translated) element.setAttribute(attribute, translated);
}

function translateElementAttributes(element, language) {
  if (!element || element.closest("script, style, [data-no-translate]")) return;
  ["placeholder", "title", "aria-label"].forEach((attribute) =>
    translateElementAttribute(element, attribute, language),
  );
}

// Aplica el idioma elegido a la interfaz, accesibilidad y textos extensos, y guarda la preferencia local.
export function applyLanguage(language = localStorage.getItem("appLanguage") || "es") {
  const normalizedLanguage = language === "en" ? "en" : "es";
  // Evita que el propio proceso de traducción dispare al observador en bucle.
  languageObserver?.disconnect();
  document.documentElement.lang = normalizedLanguage;
  document.documentElement.dataset.language = normalizedLanguage;
  isApplyingLanguage = true;

  translateElementText(document.body, normalizedLanguage);
  renderTermsContent(normalizedLanguage);
  const localizedLongText = {
    termsDesc: {
      es: "Al acceder y utilizar la plataforma CONECTA, el usuario acepta de manera integral los presentes términos y condiciones que rigen el uso de esta red social. CONECTA está diseñada como un ecosistema digital destinado a facilitar la comunicación en tiempo real, permitiendo a los usuarios establecer vínculos mediante la creación de redes de amigos, el intercambio de mensajes instantáneos y la publicación de contenido multimedia e interacciones sociales. En cumplimiento con las normativas vigentes de protección de datos personales, la plataforma se compromete a tratar la información del perfil, las listas de contactos y el contenido generado por el usuario bajo los más estrictos principios de seguridad, confidencialidad y transparencia. El usuario reconoce que es el único responsable de la veracidad de la información proporcionada y del comportamiento ético dentro de la comunidad, garantizando que sus publicaciones respeten los derechos de terceros y las normas de convivencia digital. CONECTA implementa medidas técnicas de vanguardia para asegurar la privacidad de los datos; no obstante, el usuario es responsable de la gestión de sus credenciales de acceso. La plataforma se reserva el derecho de moderar el contenido para asegurar un ambiente seguro y de actualizar estos términos para adaptarlos a la evolución tecnológica o cambios legislativos, manteniendo siempre la integridad y la protección de la identidad de sus miembros como pilares fundamentales del servicio.",
      en: "By accessing and using the CONECTA platform, the user fully accepts these terms and conditions governing the use of this social network. CONECTA is designed as a digital ecosystem intended to facilitate real-time communication, allowing users to build connections through friend networks, instant messaging, multimedia content sharing, and social interactions. In compliance with current personal data protection regulations, the platform is committed to handling profile information, contact lists, and user-generated content according to the strictest principles of security, confidentiality, and transparency. The user acknowledges that they are solely responsible for the accuracy of the information provided and for ethical behavior within the community, ensuring that their posts respect third-party rights and digital coexistence rules. CONECTA implements advanced technical measures to protect data privacy; however, the user is responsible for managing their access credentials. The platform reserves the right to moderate content to ensure a safe environment and to update these terms to reflect technological developments or legislative changes, while always maintaining the integrity and protection of its members’ identities as fundamental principles of the service.",
    },
  };
  Object.entries(localizedLongText).forEach(([id, values]) => {
    const element = document.getElementById(id);
    if (element) element.textContent = values[normalizedLanguage];
  });

  document
    .querySelectorAll("input, textarea, select, button, [title], [aria-label], option")
    .forEach((element) => {
      translateElementAttributes(element, normalizedLanguage);
      if (element.tagName === "OPTION") translateElementText(element, normalizedLanguage);
    });

  // La vista previa de la foto de perfil usa un atributo alt, que el recorrido general no traduce.
  const profilePreviewImage = document.getElementById("profilePreview");
  if (profilePreviewImage) translateElementAttribute(profilePreviewImage, "alt", normalizedLanguage);

  localStorage.setItem("appLanguage", normalizedLanguage);
  isApplyingLanguage = false;
  languageObserver?.observe(document.body, {
    childList: true,
    subtree: true,
    characterData: true,
    attributes: true,
    attributeFilter: ["placeholder", "title", "aria-label"],
  });
}

// Traduce solo los nodos recién insertados para no recorrer todo el documento
// cada vez que llega un mensaje, comentario o actualización de Supabase.
function translateAddedNode(node) {
  const language = localStorage.getItem("appLanguage") || "es";
  if (node.nodeType === Node.TEXT_NODE) {
    translateTextNode(node, language);
    return;
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return;

  translateElementText(node, language);
  const elementsToTranslate = [
    node,
    ...node.querySelectorAll("input, textarea, select, button, [title], [aria-label], option"),
  ];
  elementsToTranslate.forEach((element) => {
    translateElementAttributes(element, language);
    if (element.tagName === "OPTION") translateElementText(element, language);
  });
}

const languageObserver = new MutationObserver((records) => {
  if (isApplyingLanguage) return;
  records.forEach((record) => {
    if (record.type === "characterData") translateAddedNode(record.target);
    else if (record.type === "attributes")
      translateElementAttribute(
        record.target,
        record.attributeName,
        localStorage.getItem("appLanguage") || "es",
      );
    else record.addedNodes.forEach(translateAddedNode);
  });
});

export function iniciarTraductor() {
  languageObserver.observe(document.body, {
    childList: true,
    subtree: true,
    characterData: true,
    attributes: true,
    attributeFilter: ["placeholder", "title", "aria-label"],
  });
  applyLanguage();
}
