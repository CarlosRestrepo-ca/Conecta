// Carga las historias activas y las mantiene al día.
import { $ } from "../../nucleo/dom.js";
import {
  collection,
  db,
  doc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  refreshEvery,
} from "../../nucleo/supabase/index.js";
import { appendEmpty, communityState } from "../comunidad/comun.js";
import { openStory, visorState } from "./visor.js";

export let storyExpiryTimer = null;
export const historiasState = {
  unsubscribeStoryFeed: null,
};

export const storyCountSubscriptions = new Map();
export async function loadStories() {
  const tray = $("storiesTray");
  const list = $("storiesList");
  if (!communityState.activeUser || (!tray && !list)) return;
  try {
    const snap = await getDocs(query(collection(db, "stories"), orderBy("createdAt", "desc"), limit(60)));
    const now = Date.now();
    visorState.activeStories = snap.docs
      .map((item) => ({ id: item.id, ...item.data() }))
      .filter((story) => story.expiresAt?.toMillis?.() > now);
    if (storyExpiryTimer) clearTimeout(storyExpiryTimer);
    const nextExpiry = visorState.activeStories.reduce(
      (soonest, story) => Math.min(soonest, story.expiresAt.toMillis()),
      Infinity,
    );
    if (Number.isFinite(nextExpiry))
      storyExpiryTimer = setTimeout(loadStories, Math.min(2147483647, Math.max(50, nextExpiry - now + 50)));
    storyCountSubscriptions.forEach((unsubscribe) => unsubscribe());
    storyCountSubscriptions.clear();
    if (tray) {
      tray.replaceChildren();
      if (!visorState.activeStories.length) appendEmpty(tray, "Aún no hay historias activas.");
      visorState.activeStories.forEach((story, index) => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "story-thumbnail";
        button.setAttribute("role", "listitem");
        button.setAttribute("aria-label", `Ver historia de ${story.authorName || "Estudiante"}`);
        if (story.mediaType === "image" && story.mediaUrl) {
          const image = document.createElement("img");
          image.src = story.mediaUrl;
          image.alt = "";
          image.loading = "lazy";
          button.appendChild(image);
        } else if (story.mediaType === "video" && story.mediaUrl) {
          const video = document.createElement("video");
          video.src = story.mediaUrl;
          video.muted = true;
          video.playsInline = true;
          video.preload = "metadata";
          button.appendChild(video);
          const videoMark = document.createElement("span");
          videoMark.className = "story-video-mark";
          videoMark.textContent = "▶";
          button.appendChild(videoMark);
        } else {
          const textPreview = document.createElement("span");
          textPreview.className = "story-text-preview";
          textPreview.textContent = story.text || "Historia";
          button.appendChild(textPreview);
        }
        const author = document.createElement("span");
        author.className = "story-thumbnail-author";
        author.dataset.profileUserId = story.authorId || "";
        author.textContent = story.authorName || "Estudiante";
        button.appendChild(author);
        let views = null;
        if (story.authorId === communityState.activeUser.uid) {
          views = document.createElement("small");
          views.className = "story-thumbnail-views";
          views.textContent = String(Number(story.viewCount || 0));
          button.appendChild(views);
        }
        button.addEventListener("click", () => openStory(index));
        tray.appendChild(button);
        if (story.authorId === communityState.activeUser.uid) {
          const unsubscribe = onSnapshot(
            doc(db, "stories", story.id),
            (fresh) => {
              if (!fresh.exists()) return;
              const latest = Number(fresh.data().viewCount || 0);
              views.textContent = String(latest);
              const active = visorState.activeStories.find((item) => item.id === story.id);
              if (active) active.viewCount = latest;
            },
            () => {},
          );
          storyCountSubscriptions.set(story.id, unsubscribe);
        }
      });
    }
    if (list) {
      list.replaceChildren();
      if (!visorState.activeStories.length) appendEmpty(list, "Aún no hay historias activas.");
      visorState.activeStories.forEach((story, index) => {
        const card = document.createElement("button");
        card.type = "button";
        card.className = "campus-list-item campus-story-item";
        const name = document.createElement("strong");
        name.dataset.profileUserId = story.authorId || "";
        name.textContent = story.authorName || "Estudiante";
        const summary = document.createElement("span");
        summary.textContent = story.text || (story.mediaType === "video" ? "Video" : "Foto");
        const expires = document.createElement("small");
        expires.textContent = `Expira: ${new Date(story.expiresAt.toMillis()).toLocaleString()}`;
        card.append(name, summary, expires);
        card.addEventListener("click", () => openStory(index));
        list.appendChild(card);
      });
    }
  } catch (error) {
    if (tray) appendEmpty(tray, `No se pudieron cargar historias: ${error.message}`);
    if (list) appendEmpty(list, `No se pudieron cargar historias: ${error.message}`);
  }
}

export function watchStories() {
  if (historiasState.unsubscribeStoryFeed) historiasState.unsubscribeStoryFeed();
  const storiesQuery = query(
    collection(db, "stories"),
    orderBy("createdAt", "desc"),
    limit(60),
    refreshEvery(5 * 60 * 1000),
  );
  let firstSnapshot = true;
  let knownIds = new Set();
  historiasState.unsubscribeStoryFeed = onSnapshot(
    storiesQuery,
    (snapshot) => {
      if (firstSnapshot) {
        firstSnapshot = false;
        knownIds = new Set(snapshot.docs.map((item) => item.id));
        return;
      }
      const nextIds = new Set(snapshot.docs.map((item) => item.id));
      const structureChanged = nextIds.size !== knownIds.size || [...nextIds].some((id) => !knownIds.has(id));
      knownIds = nextIds;
      if (structureChanged) loadStories();
    },
    (error) => console.warn("No se pudieron observar historias en tiempo real:", error),
  );
}
