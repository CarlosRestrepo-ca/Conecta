// Agrupa por persona las historias de la bandeja.
import { observeStoryViewer, refreshStoryViewerControls } from "./navegacion-visor.js";
import {
  storyCardHasContent,
  storyCardIdentities,
  storyCardTimestamp,
  updateStoryCardThumbnail,
} from "./tarjeta-historia.js";
import { storyUploadZone } from "./editor.js";

// Agrupa las tarjetas de historias por autor y mantiene al comienzo el acceso para crear una historia.
const storiesTray = document.getElementById("storiesTray");
const storiesTraySection = document.getElementById("storiesTraySection");
const storyComposer = document.querySelector(".profile-story-composer");
let addStoryButton = null;
const storyGroupsByCard = new Map();
export const agrupacionState = {
  activeStoryGroup: null,
  storyViewerContentObserver: null,
  observedStoryViewer: null,
};

export let orderedStoryGroups = [];
let storyGroupingScheduled = false;
function groupActiveStories() {
  storyGroupingScheduled = false;
  if (!storiesTray) return;
  if (addStoryButton) {
    addStoryButton.hidden = false;
    addStoryButton.removeAttribute("hidden");
    addStoryButton.classList.remove("hidden");
    addStoryButton.style.setProperty("display", "grid", "important");
    addStoryButton.style.setProperty("visibility", "visible", "important");
    addStoryButton.style.setProperty("opacity", "1", "important");
    if (addStoryButton.parentElement !== storiesTray || storiesTray.firstElementChild !== addStoryButton) {
      storiesTray.prepend(addStoryButton);
    }
  }
  const trayCards = [...storiesTray.children].filter(
    (card) => card instanceof HTMLElement && !card.matches(".story-group-count, .story-add-card"),
  );
  const cards = trayCards.filter(storyCardHasContent);
  trayCards.forEach((card) => {
    card.hidden = !cards.includes(card);
  });
  storiesTraySection?.classList.toggle("stories-empty", cards.length === 0);
  cards.forEach((card) => {
    card.hidden = false;
  });

  const parents = cards.map((_, index) => index);
  const findRoot = (index) => {
    while (parents[index] !== index) {
      parents[index] = parents[parents[index]];
      index = parents[index];
    }
    return index;
  };
  const union = (first, second) => {
    const firstRoot = findRoot(first);
    const secondRoot = findRoot(second);
    if (firstRoot !== secondRoot) parents[secondRoot] = firstRoot;
  };
  const aliasesByCard = cards.map(storyCardIdentities);
  const cardsByUserId = new Map();
  aliasesByCard.forEach((aliases, index) => {
    aliases.forEach((alias) => {
      if (!alias.startsWith("user:")) return;
      const matchingCards = cardsByUserId.get(alias) || [];
      matchingCards.forEach((otherIndex) => union(index, otherIndex));
      matchingCards.push(index);
      cardsByUserId.set(alias, matchingCards);
    });
  });

  const cardsByName = new Map();
  aliasesByCard.forEach((aliases, index) => {
    aliases.forEach((alias) => {
      if (!alias.startsWith("name:")) return;
      const matchingCards = cardsByName.get(alias) || [];
      matchingCards.push(index);
      cardsByName.set(alias, matchingCards);
    });
  });
  cardsByName.forEach((matchingCards) => {
    const knownUserIds = new Set(
      matchingCards.flatMap((index) =>
        [...aliasesByCard[index]].filter((alias) => alias.startsWith("user:")),
      ),
    );
    if (knownUserIds.size <= 1) {
      matchingCards.slice(1).forEach((index) => union(matchingCards[0], index));
      return;
    }

    // Si dos cuentas distintas comparten nombre, las tarjetas sin identificador no deben unirlas en un solo grupo.
    const cardsWithoutIds = matchingCards.filter(
      (index) => ![...aliasesByCard[index]].some((alias) => alias.startsWith("user:")),
    );
    cardsWithoutIds.slice(1).forEach((index) => union(cardsWithoutIds[0], index));
  });

  const groups = new Map();
  cards.forEach((card, index) => {
    const root = findRoot(index);
    if (!groups.has(root)) groups.set(root, { cards: [], identities: new Set() });
    const group = groups.get(root);
    group.cards.push(card);
    aliasesByCard[index].forEach((alias) => group.identities.add(alias));
  });

  orderedStoryGroups = [...groups.values()].map(({ cards: groupCards, identities }) => {
    const storyTimes = groupCards.map(storyCardTimestamp);
    const hasCompleteTimestamps = storyTimes.every((timestamp) => timestamp !== null);
    const orderedCards = hasCompleteTimestamps
      ? groupCards.slice().sort((first, second) => storyCardTimestamp(first) - storyCardTimestamp(second))
      : groupCards.slice();
    return {
      identity:
        [...identities].find((identity) => identity.startsWith("user:")) ||
        [...identities][0] ||
        `story-card:${cards.indexOf(groupCards[0])}`,
      cards: orderedCards,
    };
  });
  storyGroupsByCard.clear();
  orderedStoryGroups.forEach(({ identity, cards: groupCards }) => {
    const lead = groupCards[0];
    groupCards.forEach((card, index) => storyGroupsByCard.set(card, { identity, cards: groupCards, index }));
    updateStoryCardThumbnail(lead, groupCards);
    lead.classList.add("story-thumbnail-card");
    groupCards.slice(1).forEach((card) => {
      card.hidden = true;
      card.querySelector(":scope > .story-group-count")?.remove();
      card.querySelector(":scope > .story-group-preview")?.remove();

      card.classList.remove("has-story-group", "story-thumbnail-card");
      if ("storyOriginalAriaLabel" in card.dataset) {
        const originalLabel = card.dataset.storyOriginalAriaLabel;
        if (originalLabel) card.setAttribute("aria-label", originalLabel);
        else card.removeAttribute("aria-label");
        delete card.dataset.storyOriginalAriaLabel;
      }
    });

    let count = lead.querySelector(":scope > .story-group-count");
    if (groupCards.length > 1) {
      if (!count) {
        count = document.createElement("span");
        count.className = "story-group-count";
        count.setAttribute("aria-hidden", "true");
        lead.appendChild(count);
      }
      if (count.textContent !== String(groupCards.length)) count.textContent = String(groupCards.length);
      if (!("storyOriginalAriaLabel" in lead.dataset)) {
        lead.dataset.storyOriginalAriaLabel = lead.getAttribute("aria-label") || "";
      }
      const originalLabel = lead.dataset.storyOriginalAriaLabel;
      lead.setAttribute(
        "aria-label",
        `${originalLabel ? `${originalLabel}. ` : ""}${groupCards.length} historias activas`,
      );
      lead.classList.add("has-story-group");
    } else {
      count?.remove();
      lead.classList.remove("has-story-group");
      if ("storyOriginalAriaLabel" in lead.dataset) {
        const originalLabel = lead.dataset.storyOriginalAriaLabel;
        if (originalLabel) lead.setAttribute("aria-label", originalLabel);
        else lead.removeAttribute("aria-label");
        delete lead.dataset.storyOriginalAriaLabel;
      }
    }
  });
}

function scheduleStoryGrouping() {
  if (storyGroupingScheduled) return;
  storyGroupingScheduled = true;
  window.requestAnimationFrame(groupActiveStories);
}

const storyGroupStyles = document.createElement("style");

export function iniciarAgrupacion() {
  if (storiesTray && storiesTraySection) {
    if (storyComposer) {
      storyComposer.id = "storyComposerPanel";
      storyComposer.classList.add("hidden");
      storiesTraySection.appendChild(storyComposer);
    }

    addStoryButton =
      storiesTray.querySelector(":scope > .story-add-card") || document.createElement("button");
    addStoryButton.type = "button";
    addStoryButton.className = "story-add-card";
    addStoryButton.hidden = false;
    addStoryButton.classList.remove("hidden");
    addStoryButton.style.setProperty("display", "grid", "important");
    addStoryButton.style.setProperty("visibility", "visible", "important");
    addStoryButton.style.setProperty("opacity", "1", "important");
    addStoryButton.setAttribute("aria-label", "Añadir una historia");
    addStoryButton.setAttribute("aria-expanded", "false");
    if (storyComposer) addStoryButton.setAttribute("aria-controls", storyComposer.id);
    const addStoryIcon = document.createElement("img");
    addStoryIcon.src =
      "https://uploads.onecompiler.io/448k9pkeq/448kbzjkm/%C3%83%C2%8Dcono%20de%20agg%20historia_.png";
    addStoryIcon.alt = "";
    addStoryIcon.addEventListener(
      "error",
      () => {
        addStoryIcon.replaceWith(
          Object.assign(document.createElement("span"), {
            textContent: "+",
            ariaHidden: "true",
          }),
        );
      },
      { once: true },
    );
    addStoryButton.replaceChildren(addStoryIcon);
    if (addStoryButton.parentElement !== storiesTray) storiesTray.prepend(addStoryButton);
    addStoryButton.addEventListener("click", () => {
      if (!storyComposer) return;
      const willOpen = storyComposer.classList.contains("hidden");
      storyComposer.classList.toggle("hidden", !willOpen);
      addStoryButton.setAttribute("aria-expanded", String(willOpen));
      if (willOpen) storyUploadZone?.focus();
    });
  }
  if (storiesTray) {
    const storyTrayObserver = new MutationObserver(scheduleStoryGrouping);
    storyTrayObserver.observe(storiesTray, {
      childList: true,
      attributes: true,
      attributeFilter: [
        "data-story-user-id",
        "data-story-user-uid",
        "data-story-owner-id",
        "data-story-author-id",
        "data-story-author-uid",
        "data-author-uid",
        "data-author-id",
        "data-author-user-id",
        "data-user-id",
        "data-user-uid",
        "data-profile-uid",
        "data-uid",
        "data-owner-id",
        "data-owner-uid",
        "data-story-author-name",
        "data-story-author",
        "data-story-user-name",
        "data-story-owner-name",
        "data-author-name",
        "data-user-name",
        "data-username",
      ],
    });
    storiesTray.addEventListener(
      "click",
      (event) => {
        let card = event.target;
        while (card && card.parentElement !== storiesTray) card = card.parentElement;
        if (card?.matches(".story-add-card")) return;
        let group = card && storyGroupsByCard.get(card);
        if (!group && card) {
          groupActiveStories();
          group = storyGroupsByCard.get(card);
        }
        if (!group) return;
        agrupacionState.activeStoryGroup = { ...group, cards: group.cards.slice() };
        window.setTimeout(() => {
          observeStoryViewer();
          refreshStoryViewerControls();
        }, 0);
      },
      true,
    );
    scheduleStoryGrouping();
  }
  storyGroupStyles.textContent = `
  #storiesTraySection { position: relative; z-index: 25; }
  #storiesTraySection.stories-empty .stories-tray-heading { display: none !important; }
  #storiesTray { display: flex !important; flex-wrap: nowrap; align-items: stretch; gap: 10px; overflow-x: auto; }
  #storiesTray > [hidden] { display: none !important; }
  #storiesTray > .story-thumbnail-card { position: relative; isolation: isolate; overflow: hidden; flex: 0 0 88px; width: 88px !important; min-width: 88px; height: 132px !important; }
  #storiesTray > .story-add-card { display: grid !important; order: -1; flex: 0 0 88px; place-items: center; width: 88px !important; min-width: 88px; height: 132px !important; margin: 0 !important; padding: 7px !important; overflow: hidden; border: 2px solid #2176ff !important; border-radius: 14px !important; background: #fff !important; box-shadow: 0 6px 16px rgba(33,118,255,.18); cursor: pointer; }
  #storiesTray > .story-add-card { display: grid !important; visibility: visible !important; opacity: 1 !important; }
  #storiesTray > .story-add-card img { display: block !important; visibility: visible !important; opacity: 1 !important; width: 100%; height: 100%; object-fit: contain; }
  #storiesTray > .story-add-card > span { display: grid; place-items: center; width: 100%; height: 100%; color: #2176ff; font: 700 48px/1 Arial,sans-serif; }
  #storiesTray > .story-add-card:focus-visible { outline: 3px solid rgba(33,118,255,.35); outline-offset: 2px; }
  #storyComposerPanel:not(.hidden) { position: absolute !important; z-index: 100; top: 58px; left: 0; width: min(440px, calc(100vw - 24px)) !important; max-height: calc(100dvh - 180px); margin: 0 !important; overflow-y: auto !important; box-shadow: 0 18px 48px rgba(20,60,120,.25) !important; }
  [data-theme="dark"] #storiesTray > .story-add-card { background: #203759 !important; border-color: #78aeff !important; }
  #storiesTray > .story-thumbnail-card > :not(.story-group-preview):not(.story-group-avatar):not(.story-group-count) { visibility: hidden !important; }
  #storiesTray .story-group-preview { position: absolute; z-index: 1; inset: 0; display: grid; place-items: center; overflow: hidden; padding: 9px; border-radius: inherit; background: linear-gradient(145deg,#183c75,#2176ff); color: #fff; font: 700 12px/1.25 Arial,sans-serif; text-align: center; overflow-wrap: anywhere; pointer-events: none; }
  #storiesTray .story-group-preview img, #storiesTray .story-group-preview video { width: 100%; height: 100%; object-fit: cover; }
  #storiesTray .story-group-author-name { position: absolute; z-index: 2; inset: auto 0 0; display: block; overflow: hidden; padding: 22px 8px 9px 52px; background: linear-gradient(transparent,rgba(0,0,0,.72)); color: #fff; font: 700 12px/1.2 Arial,sans-serif; text-align: left; text-overflow: ellipsis; white-space: nowrap; }
  
  #storiesTray .story-group-author-name { padding-left: 42px; font-size: 10px; }
  
  #storiesTray > .has-story-group { position: relative; }
  #storiesTray .story-group-count { position: absolute; top: 5px; right: 5px; z-index: 4; display: grid; place-items: center; min-width: 23px; height: 23px; padding: 0 5px; border: 2px solid #fff; border-radius: 999px; background: linear-gradient(135deg,#2176ff,#7c3aed); color: #fff; font: 700 11px/1 Arial,sans-serif; box-shadow: 0 2px 8px rgba(12,35,75,.28); pointer-events: none; }
  .story-viewer-content.story-group-viewer { position: relative; }
  .story-group-nav { position: absolute; z-index: 20; inset: 50% 10px auto; display: flex; align-items: center; justify-content: space-between; transform: translateY(-50%); pointer-events: none; }
  .story-group-nav-button { display: grid !important; place-items: center; width: 42px !important; min-width: 42px; height: 52px; margin: 0 !important; padding: 0 0 5px !important; border: 1px solid rgba(255,255,255,.45) !important; border-radius: 16px !important; background: rgba(13,25,45,.42) !important; color: #fff !important; font-size: 38px !important; line-height: 1; backdrop-filter: blur(8px); pointer-events: auto; }
  .story-group-nav-button:disabled { opacity: .42; }
  .story-group-progress { position: absolute; top: min(68vh, 560px); left: 50%; transform: translateX(-50%); padding: 5px 10px; border-radius: 99px; background: rgba(13,25,45,.55); color: #fff; font: 700 12px/1.2 Arial,sans-serif; pointer-events: none; }
    @media (max-width: 480px) { .story-group-nav { inset-inline: 7px; } .story-group-nav-button { width: 38px !important; min-width: 38px; height: 46px; } }
  @media (min-width: 721px) {
    .story-viewer-content img:not(#storyViewerText),
    .story-viewer-content video,
    #storyViewerMedia img,
    #storyViewerMedia video,
    #storyViewerMedia:is(img, video) {
      display: block !important;
      width: auto !important;
      height: auto !important;
      max-width: calc(100vw - 140px) !important;
      max-height: calc(100dvh - 110px) !important;
      object-fit: contain !important;
      object-position: center !important;
      margin: auto !important;
    }
  }
`;
  document.head.appendChild(storyGroupStyles);
}
