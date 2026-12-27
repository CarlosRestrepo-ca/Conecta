// Insignia de tutor y panel de administración para verificarlos.
import {
  auth,
  collection,
  db,
  doc,
  getDocs,
  isAdmin,
  onAuthStateChanged,
  onSnapshot,
  refreshEvery,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from "../../nucleo/supabase/index.js";

const DEFAULT_AVATAR = "./img/acceso.webp";
const MAX_RESULTS = 12;
const norm = (value) =>
  String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
const nameKey = (value) => norm(value).replace(/\s+/g, " ");
// La base de datos decide quién administra; aquí solo se muestra u oculta el panel.
let adminUid = "";
const isAdminUser = (user) => Boolean(user && user.uid === adminUid);
const verifiedKeys = new Set();
let unsubscribeTutors = null;
let panel = null;
let allUsers = [];
function el(tag, className = "", text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

// Insignia de tutor verificado: imagen oficial, interactiva (clic, toque o teclado).
const TUTOR_BADGE_URL = "./img/verificar.webp";
const TUTOR_ASSISTANCE_URL =
  "https://wa.me/573145033938?text=Hola,%20quiero%20solicitar%20la%20verificaci%C3%B3n%20de%20mi%20cuenta%20de%20tutor";
function createTutorBadge() {
  const badge = el("span", "tutor-verified-badge");
  badge.setAttribute("role", "button");
  badge.setAttribute("tabindex", "0");
  badge.setAttribute("aria-haspopup", "dialog");
  badge.setAttribute("aria-label", "Tutor verificado. Más información");
  badge.title = "Tutor verificado";
  const img = el("img", "tutor-verified-badge-img");
  img.src = TUTOR_BADGE_URL;
  img.alt = "";
  img.draggable = false;
  img.decoding = "async";
  badge.append(img);
  return badge;
}

// Mensaje informativo al presionar la insignia (modal con cierre por botón, clic fuera o ESC).
let tutorInfoOverlay = null;
let tutorInfoReturnFocus = null;
function ensureTutorInfoOverlay() {
  if (tutorInfoOverlay) return tutorInfoOverlay;
  const overlay = el("div", "tutor-info-overlay");
  overlay.hidden = true;
  overlay.innerHTML = `
    <section class="tutor-info-dialog" role="dialog" aria-modal="true" aria-labelledby="tutorInfoTitle" aria-describedby="tutorInfoText">
      <img class="tutor-info-badge" src="${TUTOR_BADGE_URL}" alt="" draggable="false" />
      <h2 id="tutorInfoTitle">Tutor verificado</h2>
      <p id="tutorInfoText">Esta insignia la obtienen únicamente los tutores. Si deseas que tu cuenta sea verificada, comunícate con asistencia.</p>
      <div class="tutor-info-actions">
        <a class="tutor-info-link" href="${TUTOR_ASSISTANCE_URL}" target="_blank" rel="noopener noreferrer">Contactar asistencia</a>
        <button type="button" class="tutor-info-close">Cerrar</button>
      </div>
    </section>`;
  overlay.addEventListener("click", (event) => {
    if (event.target === overlay || event.target.closest(".tutor-info-close")) closeTutorInfo();
  });
  document.body.appendChild(overlay);
  tutorInfoOverlay = overlay;
  return overlay;
}

function openTutorInfo(trigger) {
  const overlay = ensureTutorInfoOverlay();
  tutorInfoReturnFocus = trigger || null;
  overlay.hidden = false;
  overlay.querySelector(".tutor-info-close").focus();
}

function closeTutorInfo() {
  if (!tutorInfoOverlay || tutorInfoOverlay.hidden) return;
  tutorInfoOverlay.hidden = true;
  if (tutorInfoReturnFocus?.isConnected) tutorInfoReturnFocus.focus();
  tutorInfoReturnFocus = null;
}

function isTutorVerifiedName(name) {
  const key = nameKey(name);
  return Boolean(key) && verifiedKeys.has(key);
}

// Añade o quita la insignia en todos los nombres visibles (feed, comentarios, perfiles, chats, menciones).
function refreshTutorBadges(root = document) {
  root.querySelectorAll("[data-display-name], .cs-mention").forEach((node) => {
    const name = node.dataset.displayName ?? node.textContent.replace(/^@/, "");
    node.querySelectorAll(":scope > .tutor-verified-badge").forEach((badge) => badge.remove());
    if (isTutorVerifiedName(name)) node.append(createTutorBadge());
  });
}

function tutorKeys(data) {
  const profile = data.profile || {};
  return [profile.name, data.username].map(nameKey).filter(Boolean);
}

// Mantiene al día las cuentas verificadas.
function startTutorListener() {
  if (unsubscribeTutors) return;
  unsubscribeTutors = onSnapshot(
    // Cambia muy poco: basta con revisarlo cada diez minutos.
    query(collection(db, "users"), where("tutorVerified", "==", true), refreshEvery(10 * 60 * 1000)),
    (snapshot) => {
      verifiedKeys.clear();
      snapshot.docs.forEach((userDoc) => tutorKeys(userDoc.data()).forEach((key) => verifiedKeys.add(key)));
      refreshTutorBadges();
    },
    (error) => console.warn("No se pudo escuchar la verificación de tutores:", error),
  );
}

function stopTutorListener() {
  unsubscribeTutors?.();
  unsubscribeTutors = null;
  verifiedKeys.clear();
  refreshTutorBadges();
}

// El botón "Tutores" solo aparece para la cuenta administradora.
function setTutorsButtonVisible(user) {
  const button = document.getElementById("btnTutors");
  if (!button) return;
  const allowed = isAdminUser(user);
  button.style.display = allowed ? "" : "none";
  button.disabled = !allowed;
}

function setStatus(message, isError = false) {
  if (!panel) return;
  panel.status.textContent = message;
  panel.status.classList.toggle("is-error", isError);
}

function userRow(user, actionText, onAction, isDanger) {
  const row = el("div", "tutor-row");
  const avatar = el("img", "tutor-row-avatar");
  avatar.alt = "";
  avatar.loading = "lazy";
  avatar.src = user.photo || DEFAULT_AVATAR;
  avatar.onerror = () => {
    avatar.onerror = null;
    avatar.src = DEFAULT_AVATAR;
  };

  const info = el("div", "tutor-row-info");
  const name = el("strong", "tutor-row-name", user.name);
  if (user.tutorVerified) name.append(createTutorBadge());
  info.append(name, el("small", "", `@${user.username || "usuario"}`), el("small", "", user.email || ""));

  const button = el("button", "tutor-row-action" + (isDanger ? " is-danger" : ""), actionText);
  button.type = "button";
  button.addEventListener("click", async () => {
    button.disabled = true;
    try {
      await onAction();
    } finally {
      button.disabled = false;
    }
  });

  row.append(avatar, info, button);
  return row;
}

// Guarda la verificación en Supabase; el listener actualiza las insignias en todas las vistas.
async function setTutorVerified(uid, verified) {
  if (!isAdminUser(auth.currentUser)) {
    alert("Esta acción solo está disponible para la cuenta administradora.");
    return;
  }
  if (!verified && !confirm("¿Quitar la verificación de tutor a esta cuenta?")) return;
  setStatus("Guardando cambios…");
  try {
    await updateDoc(
      doc(db, "users", uid),
      verified
        ? { tutorVerified: true, tutorVerifiedAt: serverTimestamp(), tutorVerifiedBy: auth.currentUser.uid }
        : { tutorVerified: false, tutorVerifiedAt: null, tutorVerifiedBy: null },
    );
    const target = allUsers.find((user) => user.uid === uid);
    if (target) target.tutorVerified = verified;
    setStatus(verified ? "Tutor verificado." : "Verificación retirada.");
    renderLists();
  } catch (error) {
    setStatus("No se pudo guardar: " + error.message, true);
  }
}

function renderLists() {
  if (!panel) return;
  const me = auth.currentUser?.uid;
  const others = allUsers.filter((user) => user.uid !== me);
  const term = nameKey(panel.input.value);

  panel.results.replaceChildren();
  if (!term) {
    panel.results.append(el("p", "tutor-empty", "Escribe un nombre, @usuario o correo para buscar cuentas."));
  } else {
    const matches = others
      .filter(
        (user) =>
          !user.tutorVerified &&
          [user.name, user.username, user.email].some((value) => norm(value).includes(term)),
      )
      .slice(0, MAX_RESULTS);
    if (!matches.length) {
      panel.results.append(el("p", "tutor-empty", "No hay cuentas sin verificar con ese dato."));
    }
    matches.forEach((user) =>
      panel.results.append(
        userRow(user, "Verificar como tutor", () => setTutorVerified(user.uid, true), false),
      ),
    );
  }

  panel.tutors.replaceChildren();
  const verified = allUsers.filter((user) => user.tutorVerified);
  if (!verified.length) {
    panel.tutors.append(el("p", "tutor-empty", "Aún no hay tutores verificados."));
  }
  verified.forEach((user) =>
    panel.tutors.append(userRow(user, "Quitar verificación", () => setTutorVerified(user.uid, false), true)),
  );
}

async function loadUsers() {
  setStatus("Cargando cuentas…");
  try {
    const snapshot = await getDocs(collection(db, "users"));
    allUsers = snapshot.docs.map((userDoc) => {
      const data = userDoc.data();
      const profile = data.profile || {};
      return {
        uid: userDoc.id,
        name: String(profile.name || "").trim() || String(data.username || "").trim() || "Usuario",
        username: String(data.username || "").trim(),
        email: String(data.email || "").trim(),
        photo: profile.photo || "",
        tutorVerified: data.tutorVerified === true,
      };
    });
    setStatus("");
    renderLists();
  } catch (error) {
    setStatus("No se pudieron cargar las cuentas: " + error.message, true);
  }
}

function buildPanel() {
  const wrap = el("div", "tutor-admin");
  const intro = el(
    "p",
    "tutor-admin-intro",
    "Verifica cuentas de tutores para mostrar su insignia en toda la app. Los cambios se guardan al instante.",
  );

  const input = el("input", "tutor-search-input");
  input.type = "search";
  input.autocomplete = "off";
  input.placeholder = "Buscar por nombre, @usuario o correo";
  input.setAttribute("aria-label", "Buscar cuenta para verificar como tutor");
  input.addEventListener("input", renderLists);

  const status = el("p", "tutor-status");
  status.setAttribute("role", "status");
  status.setAttribute("aria-live", "polite");

  const results = el("div", "tutor-list");
  const tutorsTitle = el("h3", "tutor-section-title", "Tutores verificados");
  const tutors = el("div", "tutor-list");

  panel = { input, status, results, tutors };
  wrap.append(intro, input, status, results, tutorsTitle, tutors);
  return wrap;
}

function openTutorsPanel() {
  if (!isAdminUser(auth.currentUser)) {
    alert("Esta opción es exclusiva de la cuenta administradora.");
    return;
  }
  const content = document.getElementById("settingsDetailContent");
  const title = document.getElementById("settingsDetailTitle");
  const settingsModal = document.getElementById("settingsModal");
  const detailModal = document.getElementById("settingsDetailModal");
  if (!content || !title || !detailModal) return;

  title.textContent = "Tutores";
  content.replaceChildren(buildPanel());
  document.getElementById("settingsDetailBack").hidden = settingsModal?.classList.contains("hidden") ?? true;
  settingsModal?.classList.add("hidden");
  detailModal.classList.remove("hidden");
  loadUsers();
}

export function iniciarTutores() {
  // Fase de captura en window: se ejecuta antes que los listeners de document de script.js,
  // así la insignia no abre el perfil ni activa la publicación o el comentario donde está.
  window.addEventListener(
    "click",
    (event) => {
      const badge = event.target.closest?.(".tutor-verified-badge");
      if (!badge) return;
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
      openTutorInfo(badge);
    },
    true,
  );
  window.addEventListener(
    "keydown",
    (event) => {
      const badge = event.target.closest?.(".tutor-verified-badge");
      if (badge && (event.key === "Enter" || event.key === " ")) {
        event.preventDefault();
        event.stopPropagation();
        event.stopImmediatePropagation();
        openTutorInfo(badge);
        return;
      }
      if (event.key === "Escape" && tutorInfoOverlay && !tutorInfoOverlay.hidden) {
        event.preventDefault();
        closeTutorInfo();
      }
    },
    true,
  );
  // Exposición para otros módulos (script.js y comments-system.js).
  window.isTutorVerifiedName = isTutorVerifiedName;
  window.createTutorBadge = createTutorBadge;
  document.getElementById("btnTutors")?.addEventListener("click", (event) => {
    event.preventDefault();
    openTutorsPanel();
  });
  onAuthStateChanged(auth, async (user) => {
    adminUid = "";
    setTutorsButtonVisible(user);
    if (user)
      isAdmin().then((yes) => {
        if (!yes || auth.currentUser?.uid !== user.uid) return;
        adminUid = user.uid;
        setTutorsButtonVisible(user);
      });
    if (user) startTutorListener();
    else stopTutorListener();
  });
}
