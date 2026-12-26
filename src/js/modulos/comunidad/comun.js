// Funciones y estado que comparten historias, grupos, eventos y moderación.

export const communityState = {
  activeUser: null,
};

export function escapeText(value) {
  return String(value || "").trim();
}

export function displayName(data) {
  return data.profile?.name?.trim() || data.username || "Estudiante";
}

export function appendEmpty(parent, text) {
  const message = document.createElement("p");
  message.className = "campus-empty";
  message.textContent = text;
  parent.appendChild(message);
}
