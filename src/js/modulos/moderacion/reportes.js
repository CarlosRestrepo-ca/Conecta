// Panel de la cuenta administradora para revisar los reportes de usuarios.
import {
  auth,
  collection,
  db,
  doc,
  getDocs,
  isAdmin,
  limit,
  onAuthStateChanged,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
} from "../../nucleo/supabase/index.js";
import { closeSettingsDetail, openSettingsDetail } from "../ajustes/detalle.js";
import { showUserInfo } from "../perfil/perfil-publico.js";

const REASONS = {
  harassment: "Acoso",
  spam: "Spam",
  unsafe: "Contenido inapropiado",
  other: "Otro",
};
const button = document.getElementById("btnReports");
const summary = document.getElementById("reportsSummary");
let reports = [];
let names = new Map();
let filter = "open";

function el(tag, className = "", text = "") {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

const isOpen = (report) => report.status !== "resolved";
const nameOf = (uid) => names.get(uid) || "Usuario eliminado";

async function loadReports() {
  const [reportsSnap, usersSnap] = await Promise.all([
    getDocs(query(collection(db, "userReports"), orderBy("createdAt", "desc"), limit(200))),
    getDocs(collection(db, "users")),
  ]);
  reports = reportsSnap.docs.map((item) => ({ id: item.id, ...item.data() }));
  names = new Map(
    usersSnap.docs.map((item) => {
      const data = item.data();
      return [item.id, data.profile?.name?.trim() || data.username || "Usuario"];
    }),
  );
  updateSummary();
}

function updateSummary() {
  const pending = reports.filter(isOpen).length;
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
  reported.append(el("span", "", "Reportado: "), personButton(report.reportedUid));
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
  card.append(top, reported, reporter, action);
  return card;
}

function renderPanel() {
  const root = document.getElementById("reportsPanel");
  if (!root) return;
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

async function showReports() {
  filter = "open";
  openSettingsDetail(
    "Reportes",
    '<div id="reportsPanel" class="reports-panel"><p class="report-empty" role="status">Cargando reportes…</p></div>',
  );
  try {
    await loadReports();
    renderPanel();
  } catch (error) {
    const root = document.getElementById("reportsPanel");
    root?.replaceChildren(el("p", "report-empty", "No se pudieron cargar los reportes: " + error.message));
  }
}

export function iniciarReportes() {
  if (!button) return;
  button.addEventListener("click", showReports);
  // El botón es una comodidad: los permisos reales los comprueba la base de datos.
  onAuthStateChanged(auth, async (user) => {
    button.hidden = true;
    reports = [];
    if (!user || !(await isAdmin()) || auth.currentUser?.uid !== user.uid) return;
    button.hidden = false;
    loadReports().catch((error) => console.warn("No se pudieron cargar los reportes:", error));
  });
}
