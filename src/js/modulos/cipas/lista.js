// Tarjetas de cada grupo, integrantes y gestión.
import { $ } from "../../nucleo/dom.js";
import { avatarColor, initialsOf } from "../grupos/personas.js";
import { openChat } from "./chat.js";
import { acceptRequest, addMember, deleteCipa, leaveCipa, rejectRequest, requestJoin } from "./acciones.js";
import { getCareerUsers } from "./datos.js";
import { button, el, memberNamesOf, statusFor } from "./comun.js";
import { cipasState, MAX_MEMBERS, MIN_MEMBERS, searchValues } from "./estado.js";

// ---------- Render de la lista ----------
export function renderList() {
  const list = $("cipasList");
  if (!list) return;
  if (cipasState.managingId && !cipasState.cipas.some((cipaItem) => cipaItem.id === cipasState.managingId))
    cipasState.managingId = null;
  list.replaceChildren();
  if (!cipasState.cipas.length) {
    list.append(
      el(
        "p",
        "cipas-empty",
        cipasState.isTutor
          ? "Aún no hay CIPAS creadas."
          : cipasState.profile?.career
            ? "Aún no hay CIPAS en tu carrera. ¡Crea la primera!"
            : "",
      ),
    );
    return;
  }
  // Primero mis CIPAS; después, las demás de la carrera.
  const isMine = (cipaItem) => (cipaItem.memberIds || []).includes(cipasState.me.uid);
  const sections = cipasState.isTutor
    ? [["Todas las CIPAS", cipasState.cipas]]
    : [
        ["Mi CIPAS", cipasState.cipas.filter(isMine)],
        ["Otras CIPAS de tu carrera", cipasState.cipas.filter((cipaItem) => !isMine(cipaItem))],
      ];
  sections
    .filter(([, items]) => items.length)
    .forEach(([title, items]) => {
      list.append(el("h3", "cipas-list-title", title), ...items.map(renderCard));
    });
}

// Cinco casillas: las ocupadas van llenas y la tercera marca el mínimo.
function renderSeats(count) {
  const box = el("div", "cipaui-seats");
  box.setAttribute("role", "img");
  box.setAttribute("aria-label", `${count} de ${MAX_MEMBERS} integrantes`);
  for (let seat = 1; seat <= MAX_MEMBERS; seat++) {
    box.append(el("i", `${seat <= count ? "is-taken" : ""}${seat > MIN_MEMBERS ? " is-extra" : ""}`.trim()));
  }
  return box;
}

function toggleManage(cipaItem) {
  cipasState.managingId = cipasState.managingId === cipaItem.id ? null : cipaItem.id;
  renderList();
}

function renderCard(cipaItem) {
  const members = cipaItem.memberIds || [];
  const requests = cipaItem.requestIds || [];
  const count = members.length;
  const isMember = members.includes(cipasState.me.uid);
  const isCreator = cipaItem.createdBy === cipasState.me.uid;
  const isFull = count >= MAX_MEMBERS;
  const isOpen = cipasState.managingId === cipaItem.id;
  const status = statusFor(count);
  const name = cipaItem.name || "CIPAS";

  const card = el("article", `cipaui-card${isMember ? " is-member" : ""}`);
  card.dataset.cipaId = cipaItem.id;

  const head = el("div", "cipaui-card-head");
  const avatar = el("span", "chat-row-avatar", initialsOf(name));
  avatar.setAttribute("aria-hidden", "true");
  avatar.dataset.noTranslate = "";
  avatar.style.background = avatarColor(cipaItem.id);
  const heading = el("div", "cipaui-heading");
  heading.append(
    el("h4", "cipaui-name", name),
    el(
      "p",
      "cipaui-meta",
      isCreator ? "Creada por ti" : `Creada por ${cipaItem.createdByName || "un estudiante"}`,
    ),
  );
  head.append(avatar, heading);
  if (isMember && !cipasState.isTutor) {
    const options = button("⋯", "cipaui-options", () => toggleManage(cipaItem));
    options.setAttribute("aria-label", `Opciones de ${name}`);
    options.setAttribute("aria-expanded", String(isOpen));
    head.append(options);
  }

  const countRow = el("div", "cipaui-count");
  countRow.append(
    el("strong", "", `${count} de ${MAX_MEMBERS} integrantes`),
    el("span", `cipaui-chip cipaui-chip-${status.kind}`, status.text),
  );
  card.append(head, countRow, renderSeats(count));

  // Tutores verificados: solo ven la lista de integrantes, sin unirse ni gestionar.
  if (cipasState.isTutor) {
    const isViewing = cipasState.viewingMembersId === cipaItem.id;
    card.append(
      button(isViewing ? "Ocultar integrantes" : "Ver integrantes", "cipaui-btn cipaui-btn-primary", () => {
        cipasState.viewingMembersId = isViewing ? null : cipaItem.id;
        renderList();
      }),
    );
    if (isViewing) card.append(renderMembersList(cipaItem));
    return card;
  }

  if (isMember) {
    const names = memberNamesOf(cipaItem);
    if (names.length) card.append(el("p", "cipaui-members", names.join(" · ")));
  }

  const actions = el("div", "cipaui-actions");
  if (isMember) {
    actions.append(button("Abrir chat", "cipaui-btn cipaui-btn-primary", () => openChat(cipaItem.id)));
    if (isCreator && requests.length && !isOpen) {
      actions.append(
        button(
          `Ver ${requests.length} solicitud${requests.length === 1 ? "" : "es"}`,
          "cipaui-btn cipaui-btn-notice",
          () => toggleManage(cipaItem),
        ),
      );
    }
  } else if (isFull) {
    actions.append(button("Cupo completo", "cipaui-btn", () => {}, true));
  } else if (requests.includes(cipasState.me.uid)) {
    actions.append(button("Solicitud enviada", "cipaui-btn", () => {}, true));
  } else {
    actions.append(button("Solicitar unirme", "cipaui-btn cipaui-btn-primary", () => requestJoin(cipaItem)));
  }
  card.append(actions);

  if (isOpen && isCreator) card.append(renderManage(cipaItem));
  else if (isOpen && isMember) {
    const box = el("div", "cipaui-manage");
    box.append(button("Abandonar CIPAS", "cipaui-btn cipaui-btn-danger", () => leaveCipa(cipaItem)));
    card.append(box);
  }
  return card;
}

// Lista ordenada alfabéticamente con los nombres de los integrantes (vista de tutor).
function renderMembersList(cipaItem) {
  const names = memberNamesOf(cipaItem).sort((a, b) => a.localeCompare(b, "es"));
  const box = el("div", "cipaui-members-view");
  box.append(el("h4", "cipaui-subtitle", `Integrantes (${names.length} / ${MAX_MEMBERS})`));
  if (!names.length) {
    box.append(el("p", "cipaui-muted", "Esta CIPAS aún no tiene integrantes."));
    return box;
  }
  const list = el("ol", "cipaui-members-ol");
  names.forEach((name) => list.append(el("li", "", name)));
  box.append(list);
  return box;
}

function renderManage(cipaItem) {
  const count = (cipaItem.memberIds || []).length;
  const requests = cipaItem.requestIds || [];
  const full = count >= MAX_MEMBERS;
  const box = el("div", "cipaui-manage");

  if (full)
    box.append(
      el("p", "cipaui-warning", "La CIPAS está completa: no puedes añadir ni aceptar más integrantes."),
    );

  box.append(el("h5", "cipaui-subtitle", `Solicitudes pendientes (${requests.length})`));
  if (!requests.length) box.append(el("p", "cipaui-muted", "No hay solicitudes pendientes."));
  requests.forEach((uid) => {
    const row = el("div", "cipaui-row");
    row.append(
      el("span", "cipaui-row-name", cipaItem.requestNames?.[uid] || "Estudiante"),
      button("Aceptar", "cipaui-btn cipaui-btn-primary", () => acceptRequest(cipaItem, uid), full),
      button("Rechazar", "cipaui-btn cipaui-btn-danger", () => rejectRequest(cipaItem, uid)),
    );
    box.append(row);
  });

  box.append(el("h5", "cipaui-subtitle", "Añadir integrante"));
  const input = el("input", "cipaui-search");
  input.type = "search";
  input.placeholder = "Buscar estudiante de tu carrera";
  input.setAttribute("aria-label", "Buscar estudiante por nombre");
  input.value = searchValues.get(cipaItem.id) || "";
  const suggestions = el("div", "cipaui-suggestions");
  input.addEventListener("input", () => {
    searchValues.set(cipaItem.id, input.value);
    fillSuggestions(cipaItem, suggestions, input.value);
  });
  box.append(input, suggestions);
  if (input.value.trim()) fillSuggestions(cipaItem, suggestions, input.value);
  box.append(button("Eliminar CIPAS", "cipaui-btn cipaui-btn-danger", () => deleteCipa(cipaItem)));
  return box;
}

// Sugerencias en tiempo real: misma carrera, por nombre, y que aún no estén en la CIPAS.
async function fillSuggestions(cipaItem, container, rawTerm) {
  const term = rawTerm.trim().toLocaleLowerCase();
  container.replaceChildren();
  if (term.length < 2) return;
  try {
    const users = await getCareerUsers();
    const members = cipaItem.memberIds || [];
    const matches = users
      .filter(
        (person) =>
          !members.includes(person.uid) &&
          `${person.name} ${person.username}`.toLocaleLowerCase().includes(term),
      )
      .slice(0, 6);
    if (!matches.length) {
      container.append(el("p", "cipaui-muted", "No se encontraron estudiantes disponibles de tu carrera."));
      return;
    }
    matches.forEach((person) => {
      const row = el("div", "cipaui-row");
      row.append(
        el("span", "cipaui-row-name", person.name + (person.username ? ` · @${person.username}` : "")),
        button(
          "Añadir",
          "cipaui-btn cipaui-btn-primary",
          () => addMember(cipaItem, person),
          members.length >= MAX_MEMBERS,
        ),
      );
      container.append(row);
    });
  } catch (error) {
    container.append(el("p", "cipaui-muted", `No se pudieron buscar estudiantes: ${error.message}`));
  }
}
