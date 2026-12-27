// Lee autor, fecha y contenido de cada tarjeta de historia y arma su miniatura.
import { crearAvatar } from "../../nucleo/avatar.js";
import { readStoryBackground } from "./fondo-texto.js";

export function storyCardIdentities(card) {
  const identities = new Set();
  // story-uid identifica una historia, no al autor; usarlo separaba las historias del mismo usuario.
  const identitySelector = [
    "[data-story-user-id]",
    "[data-story-user-uid]",
    "[data-story-owner-id]",
    "[data-story-author-id]",
    "[data-story-author-uid]",
    "[data-author-uid]",
    "[data-author-id]",
    "[data-author-user-id]",
    "[data-user-id]",
    "[data-user-uid]",
    "[data-profile-uid]",
    "[data-uid]",
    "[data-owner-id]",
    "[data-owner-uid]",
  ].join(", ");
  const dataKeys = [
    "storyUserId",
    "storyUserUid",
    "storyOwnerId",
    "storyAuthorId",
    "storyAuthorUid",
    "authorUid",
    "authorId",
    "authorUserId",
    "userId",
    "userUid",
    "profileUid",
    "uid",
    "ownerId",
    "ownerUid",
  ];
  const nodes = [card, ...card.querySelectorAll(identitySelector)];

  nodes.forEach((node) => {
    dataKeys.forEach((key) => {
      const value = node.dataset[key]?.trim();
      if (value) identities.add(`user:${value.toLowerCase()}`);
    });
  });

  const authorName = storyCardAuthorName(card);
  if (authorName) identities.add(`name:${authorName.normalize("NFKC").toLowerCase()}`);
  return identities;
}

export function storyCardHasContent(card) {
  const storyText =
    card.dataset.storyText ||
    card.querySelector(".story-text, [data-story-text], .story-card-text, .story-text-preview")?.textContent;
  const hasStoryText = Boolean(storyText?.trim());
  const storyMedia = [...card.querySelectorAll("img, video")].filter(
    (media) => !media.closest(".story-group-preview"),
  );
  const profileImage = storyExplicitProfileImage(card);
  const hasStoryMedia = storyMedia.some(
    (media) =>
      media instanceof HTMLVideoElement ||
      media !== profileImage ||
      media.matches(".story-media, [data-story-media]"),
  );
  const hasStoryRecord = ["storyId", "storyUid", "storyMediaUrl", "storyImageUrl", "storyVideoUrl"].some(
    (key) => Boolean(card.dataset[key]?.trim()),
  );
  const hasBackgroundMedia = [card, ...card.querySelectorAll("*")].some((element) =>
    /url\(/i.test(getComputedStyle(element).backgroundImage),
  );
  return hasStoryText || hasStoryMedia || hasStoryRecord || hasBackgroundMedia;
}

export function storyCardTimestamp(card) {
  const timestampValues = [
    card.querySelector("time[datetime]")?.dateTime,
    card.dataset.storyCreatedAt,
    card.dataset.storyTimestamp,
    card.dataset.createdAt,
    card.dataset.timestamp,
    card.querySelector("time")?.textContent,
  ];
  for (const value of timestampValues) {
    if (value === null || value === undefined || value === "") continue;
    if (typeof value === "object") {
      const milliseconds =
        typeof value.toMillis === "function"
          ? value.toMillis()
          : Number.isFinite(value.seconds)
            ? value.seconds * 1000
            : NaN;
      if (Number.isFinite(milliseconds)) return milliseconds;
    }
    const text = String(value).trim();
    const numeric = Number(text);
    if (Number.isFinite(numeric) && numeric > 0) return numeric < 1e12 ? numeric * 1000 : numeric;
    const parsed = Date.parse(text);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

function storyExplicitProfileImage(card) {
  const images = [...card.querySelectorAll("img")];
  return (
    images.find((image) =>
      /profile|avatar|perfil|usuario|user-photo|profile-pic/i.test(
        `${image.className} ${image.id} ${image.alt} ${image.dataset.type || ""} ${image.dataset.role || ""}`,
      ),
    ) ||
    images.find((image) => image.alt.trim() && !/^(historia|story|foto|imagen)$/i.test(image.alt.trim())) ||
    null
  );
}

function storyProfileImage(card) {
  return storyExplicitProfileImage(card) || card.querySelector("img");
}

function storyCardAuthorName(card) {
  const nameSelector =
    ".story-author, .story-user-name, .story-card-name, .story-card-author, .story-username, .story-name, [data-story-author], [data-story-author-name], [data-story-user-name], [data-story-owner-name], [data-author-name], [data-user-name], [data-username]";
  const nameNodes = [...card.querySelectorAll(nameSelector)];
  if (card.matches(nameSelector)) nameNodes.unshift(card);
  const candidates = [
    card.dataset.storyAuthorName,
    card.dataset.storyAuthor,
    card.dataset.storyUserName,
    card.dataset.storyOwnerName,
    card.dataset.authorName,
    card.dataset.userName,
    card.dataset.username,
    ...nameNodes.map((node) => node.textContent),
    (card.dataset.storyOriginalAriaLabel || card.getAttribute("aria-label"))?.replace(
      /^(ver|abrir)\s+(la\s+)?historias?\s+(de|del)\s+/i,
      "",
    ),
    storyExplicitProfileImage(card)?.alt?.replace(/^(foto|imagen|perfil|avatar)(\s+(de|del))?\s+/i, ""),
  ];
  return (
    candidates
      .map((value) => value?.normalize("NFKC").trim().replace(/\s+/g, " "))
      .find(
        (value) => value && value.length < 100 && !/^(historia|story|foto|imagen|usuario)$/i.test(value),
      ) || ""
  );
}

export function updateStoryCardThumbnail(card, cards) {
  const timestampedStories = cards
    .map((story) => ({ story, timestamp: storyCardTimestamp(story) }))
    .filter(({ timestamp }) => timestamp !== null);
  const latestCard = timestampedStories.length
    ? timestampedStories.reduce((latest, item) => (item.timestamp >= latest.timestamp ? item : latest)).story
    : cards[cards.length - 1];
  const latestProfileImage = storyExplicitProfileImage(latestCard);
  const profileUrl =
    cards
      .map(
        (story) =>
          story.dataset.profileImage ||
          story.dataset.profileImageUrl ||
          story.dataset.profilePhoto ||
          story.dataset.profilePhotoUrl ||
          story.dataset.avatarUrl ||
          story.dataset.avatar ||
          story.dataset.userPhoto ||
          story.dataset.profilePic ||
          story.dataset.photoUrl,
      )
      .find(Boolean) ||
    latestProfileImage?.currentSrc ||
    latestProfileImage?.src ||
    cards
      .map(storyProfileImage)
      .map((image) => image?.currentSrc || image?.src)
      .find(Boolean) ||
    "";
  const latestImage = [...latestCard.querySelectorAll("img")].find((image) => image !== latestProfileImage);
  const latestVideo = latestCard.querySelector("video");
  const mediaUrl =
    profileUrl ||
    latestVideo?.poster ||
    latestImage?.currentSrc ||
    latestImage?.src ||
    latestVideo?.currentSrc ||
    latestVideo?.src ||
    "";
  let preview = card.querySelector(":scope > .story-group-preview");
  if (!preview) {
    preview = document.createElement("span");
    preview.className = "story-group-preview";
    preview.setAttribute("aria-hidden", "true");
    card.prepend(preview);
  }
  preview.replaceChildren();
  if (mediaUrl) {
    const media = document.createElement(
      latestVideo && !latestVideo.poster && !latestImage ? "video" : "img",
    );
    media.src = mediaUrl;
    media.alt = "";
    if (media instanceof HTMLVideoElement) {
      media.muted = true;
      media.loop = true;
      media.autoplay = true;
      media.playsInline = true;
      media.preload = "metadata";
    }
    preview.appendChild(media);
  } else {
    const storyTextNode = latestCard.querySelector(
      ".story-text, [data-story-text], .story-card-text, .story-text-preview",
    );
    const text = storyTextNode?.textContent?.trim();
    if (text) {
      // Las historias de texto se ven con el color que eligió su autor.
      const background = readStoryBackground(text);
      preview.textContent = (background ? text.replace(background.marker, "") : text).trim().slice(0, 100);
      preview.style.background = background?.color || "";
    }
  }
  const authorName = storyCardAuthorName(latestCard) || cards.map(storyCardAuthorName).find(Boolean) || "";
  if (authorName) {
    const nameLabel = document.createElement("span");
    nameLabel.className = "story-group-author-name";
    nameLabel.textContent = authorName;
    preview.appendChild(nameLabel);
  }
  const authorId = latestCard.querySelector(".story-thumbnail-author")?.dataset.profileUserId;
  if (authorId) {
    const avatar = crearAvatar(authorId, authorName);
    avatar.classList.add("story-group-avatar");
    preview.appendChild(avatar);
  }
}
