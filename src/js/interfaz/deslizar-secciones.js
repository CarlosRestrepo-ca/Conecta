// Cambio de sección con la rueda o el desplazamiento lateral.

// Elementos de navegación y secciones
const navButtons = {
  home: document.getElementById("btnHome"),
  notifications: document.getElementById("btnNotifications"),
  users: document.getElementById("btnUsers"),
  profile: document.getElementById("btnProfile"),
  messages: document.getElementById("btnMessages"),
};
const sectionOrder = ["home", "users", "profile", "notifications", "messages"];
let currentIndex = 0; // pestaña activa actual
// Función para activar una pestaña por índice
function activateTabByIndex(idx) {
  if (idx < 0 || idx >= sectionOrder.length) return;
  currentIndex = idx;
  // Activar botón y desactivar otros
  Object.values(navButtons).forEach((btn) => btn.classList.remove("active"));
  const key = sectionOrder[currentIndex];
  if (navButtons[key]) navButtons[key].classList.add("active");
  // Aquí puedes llamar la función para mostrar la sección activa
  if (window.activateTab) window.activateTab(key);
}

// Detectar scroll horizontal en el contenedor principal
const scrollContainer = document.getElementById("mainSectionsContainer");
let scrollTimeout = null;

export function iniciarDeslizarSecciones() {
  if (scrollContainer) {
    scrollContainer.addEventListener("wheel", (event) => {
      if (Math.abs(event.deltaX) > Math.abs(event.deltaY)) {
        event.preventDefault();
        if (scrollTimeout) return; // evitar múltiples cambios rápidos

        if (event.deltaX > 0) {
          // Scroll hacia la derecha: avanzar pestaña
          if (currentIndex < sectionOrder.length - 1) {
            activateTabByIndex(currentIndex + 1);
          }
        } else if (event.deltaX < 0) {
          // Scroll hacia la izquierda: retroceder pestaña
          if (currentIndex > 0) {
            activateTabByIndex(currentIndex - 1);
          }
        }

        // Bloquea cambios rápidos por 300ms
        scrollTimeout = setTimeout(() => {
          scrollTimeout = null;
        }, 300);
      }
    });
  }
  // Inicializa en home
  activateTabByIndex(0);
}
