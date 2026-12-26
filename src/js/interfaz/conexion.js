// Indica si el dispositivo tiene conexión.

// Función para detectar estado de conexión
function updateOnlineStatus() {
  // Keep connectivity updates non-blocking; alerts here interrupted login and navigation.
  document.documentElement.dataset.network = navigator.onLine ? "online" : "offline";
}

export function iniciarConexion() {
  // Eventos para monitorizar cambios en conexión
  window.addEventListener("online", updateOnlineStatus);
  window.addEventListener("offline", updateOnlineStatus);
  // Ejecuta al cargar la app
  updateOnlineStatus();
}
