// Visor de historias, vistas y avance automático.
import { $ } from "../../nucleo/dom.js";
import {
  collection,
  db,
  deleteDoc,
  doc,
  getDoc,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
} from "../../nucleo/supabase/index.js";
import { icono } from "../../interfaz/iconos.js";
import { crearAvatar } from "../../nucleo/avatar.js";
import { fechaCompleta, fechaCorta } from "../../nucleo/fechas.js";
import { appendEmpty, communityState, displayName } from "../comunidad/comun.js";
import { loadStories } from "./historias.js";

export const visorState = {
  // Administra las historias vigentes, su reproducción y el contador de visualizaciones; caducan a las 24 horas.
  activeStories: [],
};

export let storyViewerIndex = -1;
let storyAdvanceTimer = null;
let unsubscribeStoryViews = null;
let unsubscribeStoryViewer = null;
export function closeStoryViewer() {
  clearTimeout(storyAdvanceTimer);
  storyViewerIndex = -1;
  const viewer = $("storyViewer");
  viewer?.classList.add("hidden");
  viewer?.setAttribute("aria-hidden", "true");
  document.body.classList.remove("story-viewer-open");
  $("storyViewerMedia")?.replaceChildren();
  $("storyViewerViewers")?.classList.add("hidden");
  if (unsubscribeStoryViews) unsubscribeStoryViews();
  if (unsubscribeStoryViewer) unsubscribeStoryViewer();
  unsubscribeStoryViews = unsubscribeStoryViewer = null;
}

function showNextStory(step = 1) {
  const next = storyViewerIndex + step;
  if (next < 0) return renderStoryViewer(0);
  if (next >= visorState.activeStories.length) return closeStoryViewer();
  renderStoryViewer(next);
}

async function registerStoryView(story) {
  if (!communityState.activeUser || !story || story.authorId === communityState.activeUser.uid) return;
  try {
    const userSnap = await getDoc(doc(db, "users", communityState.activeUser.uid));
    const viewerName = userSnap.exists()
      ? displayName(userSnap.data())
      : communityState.activeUser.displayName || "Estudiante";
    const storyRef = doc(db, "stories", story.id);
    const viewRef = doc(db, "stories", story.id, "views", communityState.activeUser.uid);
    await runTransaction(db, async (transaction) => {
      const [viewSnap, storySnap] = await Promise.all([transaction.get(viewRef), transaction.get(storyRef)]);
      if (!storySnap.exists() || viewSnap.exists()) return;
      transaction.set(viewRef, {
        userId: communityState.activeUser.uid,
        name: viewerName,
        viewedAt: serverTimestamp(),
      });
      transaction.update(storyRef, { viewCount: increment(1) });
    });
  } catch (error) {
    console.warn("No se pudo registrar la reproducción de la historia", error);
  }
}

function showViewCount(count) {
  const label = document.createElement("span");
  label.textContent = String(count);
  $("storyViewerViews").innerHTML = icono("ver");
  $("storyViewerViews").append(label);
}

function renderStoryViewers(story) {
  const button = $("storyViewerViews");
  const panel = $("storyViewerViewers");
  if (!button || !panel) return;
  showViewCount(Number(story.viewCount || 0));
  button.classList.toggle("hidden", story.authorId !== communityState.activeUser?.uid);
  if (story.authorId !== communityState.activeUser?.uid) return;
  if (unsubscribeStoryViews) unsubscribeStoryViews();
  const viewsRef = query(
    collection(db, "stories", story.id, "views"),
    orderBy("viewedAt", "desc"),
    limit(100),
  );
  unsubscribeStoryViews = onSnapshot(
    viewsRef,
    (snapshot) => {
      showViewCount(Number(story.viewCount || snapshot.size));
      panel.replaceChildren();
      if (snapshot.empty) return appendEmpty(panel, "Todavía no hay reproducciones.");
      snapshot.forEach((item) => {
        const row = document.createElement("div");
        row.className = "story-viewer-viewer-row";
        const timestamp = item.data().viewedAt?.toDate?.();
        const name = document.createElement("strong");
        name.textContent = item.data().name || "Estudiante";
        const time = document.createElement("small");
        time.textContent = fechaCorta(timestamp);
        row.append(crearAvatar(item.id, name.textContent), name, time);
        panel.appendChild(row);
      });
    },
    () => appendEmpty(panel, "No se pudo cargar la lista de reproducciones."),
  );
}

function renderStoryViewer(index) {
  if (!visorState.activeStories.length) return closeStoryViewer();
  storyViewerIndex = Math.max(0, Math.min(index, visorState.activeStories.length - 1));
  const story = visorState.activeStories[storyViewerIndex];
  const viewer = $("storyViewer");
  const media = $("storyViewerMedia");
  if (!viewer || !media) return;
  clearTimeout(storyAdvanceTimer);
  if (unsubscribeStoryViews) unsubscribeStoryViews();
  if (unsubscribeStoryViewer) unsubscribeStoryViewer();
  viewer.classList.remove("hidden");
  viewer.setAttribute("aria-hidden", "false");
  document.body.classList.add("story-viewer-open");
  $("storyViewerAuthor").textContent = story.authorName || "Estudiante";
  $("storyViewerAuthor").dataset.profileUserId = story.authorId || "";
  $("storyViewerAvatar").replaceChildren(crearAvatar(story.authorId, story.authorName));
  const created = story.createdAt?.toDate?.();
  $("storyViewerTime").textContent = fechaCorta(created);
  $("storyViewerTime").title = fechaCompleta(created);
  $("storyViewerText").textContent = story.text || "";
  $("storyViewerDelete").classList.toggle("hidden", story.authorId !== communityState.activeUser?.uid);
  const progress = $("storyViewerProgress");
  progress.replaceChildren();
  visorState.activeStories.forEach((_, itemIndex) => {
    const segment = document.createElement("span");
    segment.className = `story-progress-segment${itemIndex < storyViewerIndex ? " is-complete" : itemIndex === storyViewerIndex ? " is-active" : ""}`;
    progress.appendChild(segment);
  });
  media.replaceChildren();
  if (story.mediaType === "video" && story.mediaUrl) {
    const video = document.createElement("video");
    video.src = story.mediaUrl;
    video.autoplay = true;
    video.controls = true;
    video.playsInline = true;
    video.muted = true;
    video.onended = () => showNextStory(1);
    video.onloadedmetadata = () => {
      video.play().catch(() => {});
      startStoryTimer(Math.min(30000, Math.max(1000, video.duration * 1000 || 30000)));
    };
    media.appendChild(video);
    if (video.readyState >= 1) {
      video.play().catch(() => {});
      startStoryTimer(Math.min(30000, Math.max(1000, video.duration * 1000 || 30000)));
    }
  } else {
    if (story.mediaType === "image" && story.mediaUrl) {
      const image = document.createElement("img");
      image.src = story.mediaUrl;
      image.alt = `Historia de ${story.authorName || "Estudiante"}`;
      media.appendChild(image);
    }
    startStoryTimer(30000);
  }
  renderStoryViewers(story);
  if (story.authorId !== communityState.activeUser?.uid) registerStoryView(story);
  unsubscribeStoryViewer = onSnapshot(
    doc(db, "stories", story.id),
    (snapshot) => {
      if (!snapshot.exists()) return closeStoryViewer();
      const latestCount = Number(snapshot.data().viewCount || 0);
      story.viewCount = latestCount;
      if (story.authorId === communityState.activeUser?.uid) showViewCount(latestCount);
    },
    () => {},
  );
}

function startStoryTimer(duration) {
  clearTimeout(storyAdvanceTimer);
  const activeSegment = $("storyViewerProgress")?.children[storyViewerIndex];
  if (activeSegment) activeSegment.style.setProperty("--story-duration", `${duration}ms`);
  storyAdvanceTimer = setTimeout(() => showNextStory(1), duration);
}

export function openStory(index) {
  document.body.classList.add("story-viewer-open");
  renderStoryViewer(index);
}

export function iniciarVisorHistorias() {
  $("storyViewerClose")?.addEventListener("click", closeStoryViewer);
  $("storyViewerPrev")?.addEventListener("click", () => showNextStory(-1));
  $("storyViewerNext")?.addEventListener("click", () => showNextStory(1));
  $("storyViewerViews")?.addEventListener("click", () => $("storyViewerViewers")?.classList.toggle("hidden"));
  $("storyViewerDelete")?.addEventListener("click", async () => {
    const story = visorState.activeStories[storyViewerIndex];
    if (
      !story ||
      story.authorId !== communityState.activeUser?.uid ||
      !confirm("¿Eliminar esta historia para todos?")
    )
      return;
    try {
      await deleteDoc(doc(db, "stories", story.id));
      visorState.activeStories.splice(storyViewerIndex, 1);
      if (!visorState.activeStories.length) closeStoryViewer();
      else renderStoryViewer(Math.min(storyViewerIndex, visorState.activeStories.length - 1));
      await loadStories();
    } catch (error) {
      alert(`No se pudo eliminar la historia: ${error.message}`);
    }
  });
  $("storyViewer")?.addEventListener("click", (event) => {
    if (event.target === $("storyViewer")) closeStoryViewer();
  });
  document.addEventListener("keydown", (event) => {
    if (storyViewerIndex < 0) return;
    if (event.key === "Escape") closeStoryViewer();
    if (event.key === "ArrowRight") showNextStory(1);
    if (event.key === "ArrowLeft") showNextStory(-1);
  });
}
