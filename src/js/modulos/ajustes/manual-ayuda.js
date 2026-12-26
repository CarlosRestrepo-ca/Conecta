// Contenido interactivo del manual de uso.

export function iniciarManualAyuda() {
  const modal = document.getElementById("manualModal");
  if (!modal) return;

  const tabs = [...modal.querySelectorAll("[data-manual-tab]")];
  const panels = [...modal.querySelectorAll("[data-manual-panel]")];
  const search = modal.querySelector("#manualSearch");
  const noResults = modal.querySelector("#manualNoResults");
  const faqItems = [...modal.querySelectorAll("[data-manual-faq]")];
  let activeCategory = "social";

  function updateManual() {
    const query = search.value.trim().toLocaleLowerCase();
    let cardMatches = 0;
    let faqMatches = 0;
    panels.forEach((panel) => {
      let panelMatches = 0;
      panel.querySelectorAll("[data-manual-item]").forEach((card) => {
        const matches = !query || card.textContent.toLocaleLowerCase().includes(query);
        card.hidden = !matches;
        if (matches) panelMatches++;
      });
      panel.dataset.matchCount = panelMatches;
      if (query) {
        panel.hidden = panelMatches === 0;
        cardMatches += panelMatches;
      } else {
        panel.hidden = panel.dataset.manualPanel !== activeCategory;
      }
    });
    tabs.forEach((tab) => {
      const panel = modal.querySelector(`#${tab.getAttribute("aria-controls")}`);
      tab.hidden = Boolean(query) && Number(panel.dataset.matchCount) === 0;
      tab.classList.toggle("is-active", !query && tab.dataset.manualTab === activeCategory);
      tab.setAttribute("aria-selected", String(!query && tab.dataset.manualTab === activeCategory));
      tab.tabIndex = !query && tab.dataset.manualTab === activeCategory ? 0 : -1;
    });
    faqItems.forEach((item) => {
      const matches = !query || item.textContent.toLocaleLowerCase().includes(query);
      item.hidden = !matches;
      if (matches) faqMatches++;
    });
    noResults.hidden = !query || cardMatches + faqMatches > 0;
  }

  tabs.forEach((tab) =>
    tab.addEventListener("click", () => {
      activeCategory = tab.dataset.manualTab;
      updateManual();
    }),
  );
  tabs.forEach((tab, index) =>
    tab.addEventListener("keydown", (event) => {
      if (!["ArrowRight", "ArrowLeft"].includes(event.key)) return;
      event.preventDefault();
      const direction = event.key === "ArrowRight" ? 1 : -1;
      const next = (index + direction + tabs.length) % tabs.length;
      tabs[next].focus();
      tabs[next].click();
    }),
  );
  search.addEventListener("input", updateManual);
  updateManual();
}
