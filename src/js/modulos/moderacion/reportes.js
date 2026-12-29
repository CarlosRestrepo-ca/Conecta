// Panel de la cuenta administradora para revisar los reportes de personas y publicaciones.
import {
  auth,
  collection,
  db,
  doc,
  getPeople,
  isAdmin,
  limit,
  onSnapshot,
  onAuthStateChanged,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
} from "../../nucleo/supabase/index.js";
import { closeSettingsDetail, openSettingsDetail } from "../ajustes/detalle.js";
import { showUserInfo } from "../perfil/perfil-publico.js";
import { goToPost } from "../publicaciones/enlace-directo.js";

const REASONS = {
  harassment: "Acoso",
  spam: "Spam",
  unsafe: "Contenido inapropiado",
  false_info: "Información falsa",
  other: "Otro",
};
const button = document.getElementById("btnReports");
const summary = document.getElementById("reportsSummary");
let reports = [];
let loaded = false;
let names = new Map();
let filter = "open";
let stopListening = null;

function el(tag, className = "", text = "") {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

const isOpen = (report) => report.status !== "resolved";
const nameOf = (uid) => names.get(uid) || "Usuario eliminado";

// Los reportes nuevos llegan en vivo mientras la cuenta administradora usa la aplicación.
function listenReports() {
  stopListening?.();
  stopListening = onSnapshot(
    query(collection(db, "userReports"), orderBy("createdAt", "desc"), limit(200)),
    async (snap) => {
      reports = snap.docs.map((item) => ({ id: item.id, ...item.data() }));
      updateSummary();
      const people = await getPeople(reports.flatMap((item) => [item.reportedUid, item.reporterUid]));
      names = new Map(
        [...people].map(([uid, person]) => {
          const data = person.data();
          return [uid, data.profile?.name?.trim() || data.username || "Usuario"];
        }),
      );
      loaded = true;
      renderPanel();
    },
    (error) => {
      const root = document.getElementById("reportsPanel");
      root?.replaceChildren(el("p", "report-empty", "No se pudieron cargar los reportes: " + error.message));
    },
  );
}

function updateSummary() {
  const pending = reports.filter(isOpen).length;
  // Punto rojo en Ajustes y número en la opción "Reportes".
  document.getElementById("btnSettings")?.classList.toggle("con-reportes", pending > 0);
  button.classList.toggle("con-reportes", pending > 0);
  if (summary)
    summary.textContent = pending
      ? `${pending} ${pending === 1 ? "pendiente" : "pendientes"} de revisar`
      : "No hay reportes pendientes";
}

function personButton(uid) {
  const person = el("button", "report-person", nameOf(uid));
  person.type = "button";
  person.disabled = !names.has(uid);
  person.addEventListener("click", () => {
    closeSettingsDetail();
    document.getElementById("settingsMenu")?.classList.add("hidden");
    showUserInfo(uid);
  });
  return person;
}

// Texto de la publicación reportada, tal como estaba al reportarla, y acceso a ella.
function postDetails(report) {
  const box = el("div", "report-post");
  const text = el("p", "", report.postText || "Publicación sin texto.");
  if (report.postText) text.dataset.noTranslate = "";
  const open = el("button", "report-person", "Ver publicación");
  open.type = "button";
  open.addEventListener("click", () => {
    closeSettingsDetail();
    document.getElementById("settingsMenu")?.classList.add("hidden");
    goToPost(report.postId);
  });
  box.append(text, open);
  return box;
}

function reportCard(report, status) {
  const card = el("article", `report-card${isOpen(report) ? "" : " is-resolved"}`);
  const top = el("div", "report-top");
  top.append(
    el("span", "report-reason", REASONS[report.reason] || "Otro"),
    el(
      "time",
      "report-date",
      report.createdAt
        ?.toDate?.()
        .toLocaleDateString("es", { day: "numeric", month: "long", year: "numeric" }) || "",
    ),
  );
  const reported = el("p", "report-line");
  reported.append(
    el("span", "", report.postId ? "Publicación de: " : "Reportado: "),
    personButton(report.reportedUid),
  );
  const reporter = el("p", "report-line");
  reporter.append(el("span", "", "Lo reportó: "), personButton(report.reporterUid));
  const action = el("button", "report-action", isOpen(report) ? "Marcar como atendido" : "Volver a abrir");
  action.type = "button";
  action.addEventListener("click", async () => {
    action.disabled = true;
    const next = isOpen(report) ? "resolved" : "open";
    try {
      await updateDoc(doc(db, "userReports", report.id), {
        status: next,
        reviewedAt: serverTimestamp(),
        reviewedBy: auth.currentUser.uid,
      });
      report.status = next;
      updateSummary();
      renderPanel();
    } catch (error) {
      action.disabled = false;
      status.textContent = "No se pudo guardar: " + error.message;
    }
  });
  card.append(top, reported);
  if (report.postId) card.append(postDetails(report));
  if (report.details) {
    const details = el("p", "report-line report-details");
    const words = el("q", "", report.details);
    words.dataset.noTranslate = "";
    details.append(el("span", "", "Comentario: "), words);
    card.append(details);
  }
  card.append(reporter, action);
  return card;
}

function renderPanel() {
  const root = document.getElementById("reportsPanel");
  if (!root || !loaded) return;
  const pending = reports.filter(isOpen);
  const done = reports.filter((report) => !isOpen(report));
  const tabs = el("div", "report-tabs");
  [
    ["open", `Pendientes (${pending.length})`],
    ["resolved", `Atendidos (${done.length})`],
  ].forEach(([key, label]) => {
    const tab = el("button", `report-tab${filter === key ? " is-active" : ""}`, label);
    tab.type = "button";
    tab.setAttribute("aria-pressed", String(filter === key));
    tab.addEventListener("click", () => {
      filter = key;
      renderPanel();
    });
    tabs.append(tab);
  });
  const status = el("p", "report-status");
  status.setAttribute("role", "status");
  const list = el("div", "report-list");
  const shown = filter === "open" ? pending : done;
  if (!shown.length)
    list.append(
      el(
        "p",
        "report-empty",
        filter === "open" ? "✅ No hay reportes pendientes." : "Aún no has atendido reportes.",
      ),
    );
  shown.forEach((report) => list.append(reportCard(report, status)));
  root.replaceChildren(tabs, status, list);
}

function showReports() {
  filter = "open";
  openSettingsDetail(
    "Reportes",
    '<div id="reportsPanel" class="reports-panel"><p class="report-empty" role="status">Cargando reportes…</p></div>',
  );
  if (loaded) renderPanel();
  else listenReports();
}

export function iniciarReportes() {
  if (!button) return;
  button.addEventListener("click", showReports);
  // El botón es una comodidad: los permisos reales los comprueba la base de datos.
  onAuthStateChanged(auth, async (user) => {
    button.hidden = true;
    stopListening?.();
    stopListening = null;
    reports = [];
    loaded = false;
    updateSummary();
    if (!user || !(await isAdmin()) || auth.currentUser?.uid !== user.uid) return;
    button.hidden = false;
    listenReports();
  });
}
