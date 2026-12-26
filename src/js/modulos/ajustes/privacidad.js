// Quién puede ver el cumpleaños, el estado civil y el correo.
import { elements } from "../../nucleo/elementos.js";
import { getCurrentUser } from "../../nucleo/estado.js";
import { db, doc, updateDoc } from "../../nucleo/supabase/index.js";
import { closeSettingsDetail, getSettingsUserData, openSettingsDetail } from "./detalle.js";

const privacyLevels = {
  public: { label: "Público", hint: "Cualquier persona en CONECTA puede verlo." },
  friends: { label: "Amigos", hint: "Solo tus amigos podrán verlo." },
  private: { label: "Solo yo", hint: "Nadie más podrá verlo." },
};
function privacyCard(key, icon, title, description, value) {
  const safeValue = privacyLevels[value] ? value : "public";
  const options = Object.entries(privacyLevels)
    .map(
      ([level, info]) =>
        `<option value="${level}" ${level === safeValue ? "selected" : ""}>${info.label}</option>`,
    )
    .join("");
  return `<article class="acp-card" data-privacy-card="${key}" style="--acp-delay:${["birthDate", "civilStatus", "email"].indexOf(key) * 70}ms">
    <span class="acp-card-icon" aria-hidden="true">${icon}</span>
    <div class="acp-card-body">
      <h3>${title}</h3>
      <p class="acp-card-desc">${description}</p>
      <div class="acp-select-wrap">
        <select data-privacy-key="${key}" aria-label="Visibilidad: ${title}">${options}</select>
        <span class="acp-chevron" aria-hidden="true"></span>
      </div>
      <small class="acp-hint">${privacyLevels[safeValue].hint}</small>
    </div>
  </article>`;
}

export async function showAccountPrivacy() {
  const data = await getSettingsUserData();
  const privacy = data.privacy || {};
  openSettingsDetail(
    "Privacidad de la cuenta",
    `<div class="acp-root">
    <header class="acp-intro">
      <span class="acp-shield" aria-hidden="true">🔒</span>
      <div><p>Elige quién puede consultar cada dato de tu perfil.</p><small>Los cambios se aplican al guardar.</small></div>
    </header>
    <div class="acp-cards">
      ${privacyCard("birthDate", "🎂", "Fecha de nacimiento", "Define quién puede ver el día y mes de tu cumpleaños.", privacy.birthDate || "public")}
      ${privacyCard("civilStatus", "♡", "Estado civil", "Controla quién puede consultar tu estado civil.", privacy.civilStatus || "public")}
      ${privacyCard("email", "✉️", "Correo electrónico", "Decide quién puede ver el correo de tu cuenta.", privacy.email || "private")}
    </div>
    <footer class="acp-footer">
      <p id="acpStatus" class="acp-status" role="status" aria-live="polite"></p>
      <button class="settings-action acp-save" id="savePrivacySettings" type="button"><span class="acp-save-label">Guardar privacidad</span></button>
    </footer>
  </div>`,
  );
  const acpRoot = elements.settingsDetailContent.querySelector(".acp-root");
  acpRoot?.querySelectorAll("[data-privacy-key]").forEach((select) => {
    select.addEventListener("change", () => {
      const card = select.closest(".acp-card");
      const level = privacyLevels[select.value] || privacyLevels.public;
      const hint = card?.querySelector(".acp-hint");
      if (hint) hint.textContent = level.hint;
      if (card) {
        card.classList.remove("is-changed");
        void card.offsetWidth;
        card.classList.add("is-changed");
      }
      const status = document.getElementById("acpStatus");
      if (status) {
        status.textContent = "";
        status.classList.remove("is-error");
      }
    });
  });
  document.getElementById("savePrivacySettings").onclick = async () => {
    const privacyData = Object.fromEntries(
      [...elements.settingsDetailContent.querySelectorAll("[data-privacy-key]")].map((select) => [
        select.dataset.privacyKey,
        select.value,
      ]),
    );
    const saveButton = document.getElementById("savePrivacySettings");
    const saveLabel = saveButton?.querySelector(".acp-save-label");
    const status = document.getElementById("acpStatus");
    if (saveButton) {
      saveButton.disabled = true;
      saveButton.classList.add("is-saving");
    }
    if (saveLabel) saveLabel.textContent = "Guardando…";
    try {
      await updateDoc(doc(db, "users", getCurrentUser().uid), { privacy: privacyData });
      if (saveButton) {
        saveButton.classList.remove("is-saving");
        saveButton.classList.add("is-saved");
      }
      if (saveLabel) saveLabel.textContent = "¡Guardado!";
      setTimeout(() => {
        if (!elements.settingsDetailModal.classList.contains("hidden")) closeSettingsDetail();
      }, 900);
    } catch (error) {
      if (saveButton) {
        saveButton.disabled = false;
        saveButton.classList.remove("is-saving");
      }
      if (saveLabel) saveLabel.textContent = "Guardar privacidad";
      if (status) {
        status.textContent = "No se pudo guardar la privacidad: " + error.message;
        status.classList.add("is-error");
      }
    }
  };
}
