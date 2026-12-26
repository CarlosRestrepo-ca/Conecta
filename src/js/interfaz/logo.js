// Logo principal y su contador de avisos.

export function updateLogoBadge() {
  const badge = document.getElementById("logoBadge");
  if (!badge) return;
  badge.style.display = "none";
}
