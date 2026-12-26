// Ayudas para trabajar con los elementos de la página.

// Atajo para buscar un elemento por su id.
export const $ = (id) => document.getElementById(id);

export function highlightElement(el) {
  const originalBG = el.style.backgroundColor;
  el.style.backgroundColor = "#ffff88";
  setTimeout(() => {
    el.style.transition = "background-color 2.5s ease";
    el.style.backgroundColor = originalBG || "";
    setTimeout(() => (el.style.transition = ""), 2600);
  }, 10);
}
