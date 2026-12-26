// Botones para mostrar u ocultar la contraseña.

const openRegisterBtn = document.getElementById("openRegisterBtn");
const registerFullScreen = document.getElementById("registerFullScreen");
const closeRegisterBtn = document.getElementById("closeRegisterBtn");

export function iniciarVerContrasena() {
  openRegisterBtn?.addEventListener("click", () => {
    registerFullScreen?.classList.remove("hidden");
    document.getElementById("authSection")?.classList.add("hidden");
  });
  closeRegisterBtn?.addEventListener("click", () => {
    registerFullScreen?.classList.add("hidden");
    document.getElementById("authSection")?.classList.remove("hidden");
  });
  (() => {
    const labels = {
      es: { show: "Ver contraseña", hide: "Ocultar contraseña" },
      en: { show: "Show password", hide: "Hide password" },
    };
    const controls = [...document.querySelectorAll("[data-password-toggle]")];

    function updatePasswordToggle(button) {
      const input = document.getElementById(button.dataset.passwordToggle);
      if (!input) return;
      const showing = input.type === "text";
      const language =
        document.documentElement.lang.toLowerCase().startsWith("en") ||
        localStorage.getItem("appLanguage") === "en"
          ? "en"
          : "es";
      const label = labels[language][showing ? "hide" : "show"];
      button.setAttribute("aria-label", label);
      button.title = label;
      button.setAttribute("aria-pressed", String(showing));
      button.classList.toggle("is-visible", showing);
    }

    controls.forEach((button) => {
      const input = document.getElementById(button.dataset.passwordToggle);
      if (!input) return;
      updatePasswordToggle(button);
      button.addEventListener("pointerdown", (event) => event.preventDefault());
      button.addEventListener("click", () => {
        input.type = input.type === "password" ? "text" : "password";
        updatePasswordToggle(button);
        input.focus({ preventScroll: true });
      });
    });

    new MutationObserver(() => controls.forEach(updatePasswordToggle)).observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["lang", "data-language"],
    });
  })();
}
