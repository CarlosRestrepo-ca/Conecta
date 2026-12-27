// Guía de uso: recorrido que señala cada botón del menú. Sale en el primer ingreso y se repite desde Ajustes.
import { activateTab } from "../../interfaz/navegacion.js";
import { getCurrentUser } from "../../nucleo/estado.js";
import { db, doc, getDoc, updateDoc } from "../../nucleo/supabase/index.js";

const dialog = document.getElementById("usageGuide");
const hole = dialog?.querySelector(".tour-hole");
const card = dialog?.querySelector(".tour-card");
const byId = (id) => document.getElementById(id);
const seenKey = (uid) => `conecta-guia-uso_${uid}`;

const STEPS = [
  {
    title: "Te damos la bienvenida a CONECTA",
    text: "La red de tu comunidad universitaria. En menos de un minuto verás dónde está todo.",
  },
  {
    target: "btnHome",
    title: "Inicio",
    text: "Mira qué comparten tus compañeros.",
    tips: ["Publica texto, fotos o encuestas", "Sube historias con el botón +"],
  },
  {
    target: "btnNotifications",
    title: "Notificaciones",
    text: "Aquí te enteras de lo que pasa contigo.",
    tips: ["Solicitudes, comentarios y reacciones", "El número rojo indica lo que no has visto"],
  },
  {
    target: "btnUsers",
    title: "Amigos",
    text: "Encuentra a tus compañeros.",
    tips: ["Envía y acepta solicitudes de amistad", "Para chatear con alguien, primero agrégalo"],
  },
  {
    target: "btnProfile",
    title: "Perfil",
    text: "Es tu carta de presentación.",
    tips: ["Mantén al día tu foto, carrera y semestre", "Con esos datos te añaden a tus grupos"],
  },
  {
    target: "btnMessages",
    title: "Mensajes",
    text: "Chats, grupos y CIPAS en un solo lugar.",
    tips: [
      "Habla con tus amigos por texto, foto o voz",
      "Toca Grupos para crear uno o unirte",
      "Dentro de Grupos está tu CIPAS obligatorio",
    ],
  },
  {
    target: "btnSettings",
    title: "Ajustes",
    text: "Deja CONECTA a tu gusto.",
    tips: ["Modo oscuro, privacidad y notificaciones", "Repite esta guía o abre el manual cuando quieras"],
  },
];
let current = 0;
let pendingStart = false;

// Coloca el foco de luz sobre el botón y la tarjeta justo debajo.
function placeStep() {
  const target = byId(STEPS[current].target || "");
  const box = target?.getBoundingClientRect();
  const hasTarget = Boolean(box?.width);
  dialog.classList.toggle("is-centered", !hasTarget);
  if (!hasTarget) {
    card.style.removeProperty("left");
    card.style.removeProperty("top");
    return;
  }
  const size = Math.min(Math.max(box.width, box.height) + 14, 64);
  const centerX = box.left + box.width / 2;
  const centerY = box.top + box.height / 2;
  Object.assign(hole.style, {
    left: `${centerX - size / 2}px`,
    top: `${centerY - size / 2}px`,
    width: `${size}px`,
    height: `${size}px`,
  });
  const left = Math.min(Math.max(centerX - card.offsetWidth / 2, 12), innerWidth - card.offsetWidth - 12);
  const top = Math.min(centerY + size / 2 + 16, Math.max(12, innerHeight - card.offsetHeight - 12));
  card.style.left = `${left}px`;
  card.style.top = `${top}px`;
}

function showStep(index) {
  current = index;
  const step = STEPS[index];
  const isLast = index === STEPS.length - 1;
  byId("tourTitle").textContent = step.title;
  byId("tourText").textContent = step.text;
  byId("tourList").replaceChildren(
    ...(step.tips || []).map((tip) => {
      const item = document.createElement("li");
      item.textContent = tip;
      return item;
    }),
  );
  byId("tourCount").textContent = index ? `Paso ${index} de ${STEPS.length - 1}` : "Guía de uso";
  byId("tourBack").hidden = index === 0;
  byId("tourSkip").hidden = isLast;
  byId("tourNext").textContent = index === 0 ? "Empezar" : isLast ? "Listo" : "Siguiente";
  [...byId("tourDots").children].forEach((dot, position) =>
    dot.classList.toggle("is-current", position === index),
  );
  placeStep();
  byId("tourNext").focus({ preventScroll: true });
}

export function openTour() {
  if (!dialog || dialog.open || !getCurrentUser()) return;
  activateTab("home");
  scrollTo(0, 0);
  dialog.showModal();
  showStep(0);
}

// Se recuerda en la cuenta, para que no vuelva a salir en otro dispositivo.
async function markSeen() {
  const uid = getCurrentUser()?.uid;
  if (!uid) return;
  try {
    if (localStorage.getItem(seenKey(uid))) return;
    localStorage.setItem(seenKey(uid), "1");
  } catch {
    // Sin almacenamiento basta con el registro de la cuenta.
  }
  try {
    await updateDoc(doc(db, "users", uid), { guideSeen: true });
  } catch (error) {
    console.warn("No se pudo guardar que la guía ya se vio:", error);
  }
}

export async function startTourIfNew(uid) {
  if (!dialog || dialog.open || pendingStart || !uid || getCurrentUser()?.uid !== uid) return;
  pendingStart = true;
  try {
    if (localStorage.getItem(seenKey(uid))) return;
    const snap = await getDoc(doc(db, "users", uid));
    if (!snap.exists() || snap.data().guideSeen || getCurrentUser()?.uid !== uid) return;
    openTour();
  } catch (error) {
    console.warn("No se pudo abrir la guía de uso:", error);
  } finally {
    pendingStart = false;
  }
}

export function iniciarGuiaDeUso() {
  if (!dialog) return;
  byId("tourDots").replaceChildren(...STEPS.map(() => document.createElement("i")));
  byId("tourNext").addEventListener("click", () =>
    current === STEPS.length - 1 ? dialog.close() : showStep(current + 1),
  );
  byId("tourBack").addEventListener("click", () => showStep(current - 1));
  byId("tourSkip").addEventListener("click", () => dialog.close());
  // Solo cuenta como vista al terminarla o saltarla.
  dialog.addEventListener("close", markSeen);
  dialog.addEventListener("keydown", (event) => {
    if (event.key === "ArrowRight" && current < STEPS.length - 1) showStep(current + 1);
    if (event.key === "ArrowLeft" && current > 0) showStep(current - 1);
  });
  addEventListener("resize", () => dialog.open && placeStep());
  byId("btnUsageGuide")?.addEventListener("click", () => {
    byId("settingsMenu")?.classList.add("hidden");
    openTour();
  });
}
