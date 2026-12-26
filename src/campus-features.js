// Funciones de comunidad universitaria: historias, grupos, eventos, encuestas,
// moderación y presencia de escritura en chats. Usa Supabase y la cuenta activa.
import { uploadMedia } from "./media.js";
import { getApp } from "./supabase-client.js";
import { getAuth, onAuthStateChanged } from "./supabase-client.js";
import {
    addDoc, arrayUnion, collection, deleteDoc, deleteField, doc, getDoc, getDocs, getDatabase, increment, limit, onSnapshot, orderBy, query,
  runTransaction, serverTimestamp, setDoc, updateDoc,
} from "./supabase-client.js";

const auth = getAuth(getApp());
const db = getDatabase(getApp());
const $ = (id) => document.getElementById(id);
const panel = $("campusFeatures");
const openButton = $("btnCampusFeatures");
const currentUser = () => auth.currentUser;
let activeUser = null;
let unsubscribeTyping = null;
let typingWriteTimer = null;
let typingStopTimer = null;
let typingChatId = "";
const reminderTimers = new Map();
let reminderAudioContext = null;
let storyExpiryTimer = null;
let pendingFocusMessageId = "";

function playReminderSound() {
  try {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;
    reminderAudioContext ||= new AudioContextClass();
    const context = reminderAudioContext;
    if (context.state === "suspended") context.resume();
    [660, 880, 660].forEach((frequency, index) => {
      const startAt = context.currentTime + index * 0.22;
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = "sine";
      oscillator.frequency.setValueAtTime(frequency, startAt);
      gain.gain.setValueAtTime(0.0001, startAt);
      gain.gain.exponentialRampToValueAtTime(0.18, startAt + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, startAt + 0.18);
      oscillator.connect(gain).connect(context.destination);
      oscillator.start(startAt);
      oscillator.stop(startAt + 0.19);
    });
  } catch (error) {
    console.warn("No se pudo reproducir el sonido del recordatorio:", error);
  }
}

let unsubscribeStoryFeed = null;

function escapeText(value) { return String(value || "").trim(); }
function displayName(data) { return data.profile?.name?.trim() || data.username || "Estudiante"; }
function showPanel() {
  if (!activeUser) return;
  $("settingsModal")?.classList.add("hidden");
  $("settingsDetailModal")?.classList.add("hidden");
  window.activateTab?.("home");
  panel.classList.remove("hidden");
  ["homeSection", "postSection", "usersSection", "profileSection", "notificationsSection", "messagesSection", "userInfoSection"].forEach((id) => $(id)?.classList.add("hidden"));
  refreshCampusLists();
  renderBlockedUsers();
}
function closePanel() {
  panel.classList.add("hidden");
  if (activeUser) {
    $("homeSection")?.classList.remove("hidden");
    $("postSection")?.classList.remove("hidden");
    window.activateTab?.("home");
  }
  if (storyExpiryTimer) clearTimeout(storyExpiryTimer);
}
openButton?.addEventListener("click", showPanel);
$("closeCampusFeatures")?.addEventListener("click", closePanel);

onAuthStateChanged(auth, (user) => {
  activeUser = user;
  if (openButton) openButton.classList.toggle("hidden", !user);
  if (!user) {
    closePanel();
    closeGroupChat();
    if (unsubscribeTyping) unsubscribeTyping();
    unsubscribeTyping = null;
    if (unsubscribeStoryFeed) unsubscribeStoryFeed();
    unsubscribeStoryFeed = null;
    storyCountSubscriptions.forEach((unsubscribe) => unsubscribe());
    storyCountSubscriptions.clear();
    if (storyViewerIndex >= 0) closeStoryViewer();
    return;
  }
  watchStories();
  loadStories();
  if (!panel.classList.contains("hidden")) {
    refreshCampusLists();
    renderBlockedUsers();
  }
});

// Administra las historias vigentes, su reproducción y el contador de visualizaciones; caducan a las 24 horas.
let activeStories = [];
let storyViewerIndex = -1;
let storyAdvanceTimer = null;
let unsubscribeStoryViews = null;
let unsubscribeStoryViewer = null;
const storyCountSubscriptions = new Map();

async function loadStories() {
  const tray = $("storiesTray");
  const list = $("storiesList");
  if (!activeUser || (!tray && !list)) return;
  try {
    const snap = await getDocs(query(collection(db, "stories"), orderBy("createdAt", "desc"), limit(60)));
    const now = Date.now();
    activeStories = snap.docs.map((item) => ({ id: item.id, ...item.data() }))
      .filter((story) => story.expiresAt?.toMillis?.() > now);
    if (storyExpiryTimer) clearTimeout(storyExpiryTimer);
    const nextExpiry = activeStories.reduce((soonest, story) => Math.min(soonest, story.expiresAt.toMillis()), Infinity);
    if (Number.isFinite(nextExpiry)) storyExpiryTimer = setTimeout(loadStories, Math.min(2147483647, Math.max(50, nextExpiry - now + 50)));
    storyCountSubscriptions.forEach((unsubscribe) => unsubscribe());
    storyCountSubscriptions.clear();
    if (tray) {
      tray.replaceChildren();
      if (!activeStories.length) appendEmpty(tray, "Aún no hay historias activas.");
      activeStories.forEach((story, index) => {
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
        if (story.authorId === activeUser.uid) {
          views = document.createElement("small");
          views.className = "story-thumbnail-views";
          views.textContent = `◉ ${Number(story.viewCount || 0)}`;
          button.appendChild(views);
        }
        button.addEventListener("click", () => openStory(index));
        tray.appendChild(button);
        if (story.authorId === activeUser.uid) {
          const unsubscribe = onSnapshot(doc(db, "stories", story.id), (fresh) => {
            if (!fresh.exists()) return;
            const latest = Number(fresh.data().viewCount || 0);
            views.textContent = `◉ ${latest}`;
            const active = activeStories.find((item) => item.id === story.id);
            if (active) active.viewCount = latest;
          }, () => {});
          storyCountSubscriptions.set(story.id, unsubscribe);
        }
      });
    }
    if (list) {
      list.replaceChildren();
      if (!activeStories.length) appendEmpty(list, "Aún no hay historias activas.");
      activeStories.forEach((story, index) => {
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

function watchStories() {
  if (unsubscribeStoryFeed) unsubscribeStoryFeed();
  const storiesQuery = query(collection(db, "stories"), orderBy("createdAt", "desc"), limit(60));
  let firstSnapshot = true;
  let knownIds = new Set();
  unsubscribeStoryFeed = onSnapshot(storiesQuery, (snapshot) => {
    if (firstSnapshot) {
      firstSnapshot = false;
      knownIds = new Set(snapshot.docs.map((item) => item.id));
      return;
    }
    const nextIds = new Set(snapshot.docs.map((item) => item.id));
    const structureChanged = nextIds.size !== knownIds.size
      || [...nextIds].some((id) => !knownIds.has(id));
    knownIds = nextIds;
    if (structureChanged) loadStories();
  }, (error) => console.warn("No se pudieron observar historias en tiempo real:", error));
}

function closeStoryViewer() {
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
  if (next >= activeStories.length) return closeStoryViewer();
  renderStoryViewer(next);
}

async function registerStoryView(story) {
  if (!activeUser || !story || story.authorId === activeUser.uid) return;
  try {
    const userSnap = await getDoc(doc(db, "users", activeUser.uid));
    const viewerName = userSnap.exists() ? displayName(userSnap.data()) : activeUser.displayName || "Estudiante";
    const storyRef = doc(db, "stories", story.id);
    const viewRef = doc(db, "stories", story.id, "views", activeUser.uid);
    await runTransaction(db, async (transaction) => {
      const [viewSnap, storySnap] = await Promise.all([transaction.get(viewRef), transaction.get(storyRef)]);
      if (!storySnap.exists() || viewSnap.exists()) return;
      transaction.set(viewRef, { userId: activeUser.uid, name: viewerName, viewedAt: serverTimestamp() });
      transaction.update(storyRef, { viewCount: increment(1) });
    });
  } catch (error) { console.warn("No se pudo registrar la reproducción de la historia", error); }
}

function renderStoryViewers(story) {
  const button = $("storyViewerViews");
  const panel = $("storyViewerViewers");
  if (!button || !panel) return;
  button.textContent = `◉ ${Number(story.viewCount || 0)} vistas`;
  button.classList.toggle("hidden", story.authorId !== activeUser?.uid);
  if (story.authorId !== activeUser?.uid) return;
  if (unsubscribeStoryViews) unsubscribeStoryViews();
  const viewsRef = query(collection(db, "stories", story.id, "views"), orderBy("viewedAt", "desc"), limit(100));
  unsubscribeStoryViews = onSnapshot(viewsRef, (snapshot) => {
    button.textContent = `◉ ${Number(story.viewCount || snapshot.size)} vistas`;
    if (panel.classList.contains("hidden")) return;
    panel.replaceChildren();
    if (snapshot.empty) return appendEmpty(panel, "Todavía no hay reproducciones.");
    snapshot.forEach((item) => {
      const row = document.createElement("div");
      row.className = "story-viewer-viewer-row";
      const timestamp = item.data().viewedAt?.toDate?.();
      row.textContent = `${item.data().name || "Estudiante"}${timestamp ? ` · ${timestamp.toLocaleString()}` : ""}`;
      panel.appendChild(row);
    });
  }, () => appendEmpty(panel, "No se pudo cargar la lista de reproducciones."));
}

function renderStoryViewer(index) {
  if (!activeStories.length) return closeStoryViewer();
  storyViewerIndex = Math.max(0, Math.min(index, activeStories.length - 1));
  const story = activeStories[storyViewerIndex];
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
  $("storyViewerTime").textContent = story.createdAt?.toDate?.().toLocaleString?.() || "";
  $("storyViewerText").textContent = story.text || "";
  $("storyViewerDelete").classList.toggle("hidden", story.authorId !== activeUser?.uid);
  const progress = $("storyViewerProgress");
  progress.replaceChildren();
  activeStories.forEach((_, itemIndex) => {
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
  if (story.authorId !== activeUser?.uid) registerStoryView(story);
  unsubscribeStoryViewer = onSnapshot(doc(db, "stories", story.id), (snapshot) => {
    if (!snapshot.exists()) return closeStoryViewer();
    const latestCount = Number(snapshot.data().viewCount || 0);
    story.viewCount = latestCount;
    if (story.authorId === activeUser?.uid) $("storyViewerViews").textContent = `◉ ${latestCount} vistas`;
  }, () => {});
}

function startStoryTimer(duration) {
  clearTimeout(storyAdvanceTimer);
  const activeSegment = $("storyViewerProgress")?.children[storyViewerIndex];
  if (activeSegment) activeSegment.style.setProperty("--story-duration", `${duration}ms`);
  storyAdvanceTimer = setTimeout(() => showNextStory(1), duration);
}

function openStory(index) {
  document.body.classList.add("story-viewer-open");
  renderStoryViewer(index);
}

$("storyViewerClose")?.addEventListener("click", closeStoryViewer);
$("storyViewerPrev")?.addEventListener("click", () => showNextStory(-1));
$("storyViewerNext")?.addEventListener("click", () => showNextStory(1));
$("storyViewerViews")?.addEventListener("click", () => $("storyViewerViewers")?.classList.toggle("hidden"));
$("storyViewerDelete")?.addEventListener("click", async () => {
  const story = activeStories[storyViewerIndex];
  if (!story || story.authorId !== activeUser?.uid || !confirm("¿Eliminar esta historia para todos?")) return;
  try {
    await deleteDoc(doc(db, "stories", story.id));
    activeStories.splice(storyViewerIndex, 1);
    if (!activeStories.length) closeStoryViewer();
    else renderStoryViewer(Math.min(storyViewerIndex, activeStories.length - 1));
    await loadStories();
  } catch (error) { alert(`No se pudo eliminar la historia: ${error.message}`); }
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

const storyForm = $("storyForm");
const storyMediaInput = $("storyMediaInput");
const storyStatus = $("storyMediaStatus");
const publishStoryBtn = $("publishStoryBtn");
const maxStoryImageSize = 15 * 1024 * 1024;
const maxStoryVideoSize = 50 * 1024 * 1024;

function getVideoDuration(file) {
  return new Promise((resolve, reject) => {
    const video = document.createElement("video");
    const url = URL.createObjectURL(file);
    video.preload = "metadata";
    video.onloadedmetadata = () => {
      const duration = video.duration;
      URL.revokeObjectURL(url);
      if (Number.isFinite(duration)) resolve(duration);
      else reject(new Error("No se pudo verificar la duración del video."));
    };
    video.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("No se pudo leer el video seleccionado."));
    };
    video.src = url;
  });
}

storyMediaInput?.addEventListener("change", async () => {
  const file = storyMediaInput.files?.[0];
  if (!file) {
    if (storyStatus) storyStatus.textContent = "Puedes publicar texto, una foto o un video de hasta 30 segundos.";
    return;
  }
  if (storyMediaInput.files.length !== 1 || (!file.type.startsWith("image/") && !file.type.startsWith("video/"))) {
    storyMediaInput.value = "";
    if (storyStatus) storyStatus.textContent = "Selecciona una foto o un solo video.";
    return;
  }
  const isVideo = file.type.startsWith("video/");
  if (file.size > (isVideo ? maxStoryVideoSize : maxStoryImageSize)) {
    storyMediaInput.value = "";
    if (storyStatus) storyStatus.textContent = isVideo ? "El video no puede superar 50 MB." : "La foto no puede superar 15 MB.";
    return;
  }
  if (isVideo) {
    try {
      const duration = await getVideoDuration(file);
      if (duration > 30) {
        storyMediaInput.value = "";
        if (storyStatus) storyStatus.textContent = "El video debe durar 30 segundos o menos.";
        return;
      }
    } catch (error) {
      storyMediaInput.value = "";
      if (storyStatus) storyStatus.textContent = error.message;
      return;
    }
  }
  if (storyStatus) storyStatus.textContent = `${isVideo ? "Video" : "Foto"} listo para publicar: ${file.name}`;
});

async function uploadStoryMedia(file) {
  const mediaType = file.type.startsWith("video/") ? "video" : "image";
  const data = await uploadMedia(file, mediaType);
  const uploadedDuration = Number(data.duration);
  if (mediaType === "video" && (!Number.isFinite(uploadedDuration) || uploadedDuration > 30)) {
    throw new Error("El video debe durar 30 segundos o menos.");
  }
  return { mediaUrl: data.secure_url, mediaType };
}

storyForm?.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!activeUser) return alert("Debes iniciar sesión para publicar una historia.");
  const text = escapeText($("storyText").value);
  const file = storyMediaInput.files?.[0] || null;
  if (!text && !file) return alert("Escribe una historia o selecciona una foto o un video.");
  if (file?.type.startsWith("video/")) {
    try {
      if (await getVideoDuration(file) > 30) {
        storyMediaInput.value = "";
        if (storyStatus) storyStatus.textContent = "El video debe durar 30 segundos o menos.";
        return;
      }
    } catch (error) {
      storyMediaInput.value = "";
      if (storyStatus) storyStatus.textContent = error.message;
      return;
    }
  }

  publishStoryBtn.disabled = true;
  publishStoryBtn.textContent = "Publicando…";
  try {
    const userSnap = await getDoc(doc(db, "users", activeUser.uid));
    const data = userSnap.exists() ? userSnap.data() : {};
    const uploadedMedia = file ? await uploadStoryMedia(file) : {};
    const created = Date.now();
    await addDoc(collection(db, "stories"), {
      authorId: activeUser.uid,
      authorName: displayName(data),
      text,
      ...uploadedMedia,
      createdAt: serverTimestamp(),
      expiresAt: new Date(created + 24 * 60 * 60 * 1000),
    });
    storyForm.reset();
    if (storyStatus) storyStatus.textContent = "Puedes publicar texto, una foto o un video de hasta 30 segundos.";
    await loadStories();
    alert("Historia publicada. Estará disponible durante 24 horas.");
  } catch (error) {
    alert(`No se pudo publicar la historia: ${error.message}`);
  } finally {
    publishStoryBtn.disabled = false;
    publishStoryBtn.textContent = "Publicar historia";
  }
});

// Cada grupo guarda sus mensajes en una subcolección propia y mantiene una conversación colectiva independiente.
let unsubscribeGroupMessages = null;
let activeGroupChatId = "";
let activeGroupRecorder = null;
let activeGroupMediaStream = null;
let groupUsersCache = null;
const groupConversationEntries = new Map();
const conversationListObserver = $("usersInMessages") ? new MutationObserver(() => {
  const list = $("usersInMessages");
  if (!list) return;
  for (const [groupId, entry] of groupConversationEntries) {
    if (![...list.children].includes(entry)) list.appendChild(entry);
  }
}) : null;
conversationListObserver?.observe($("usersInMessages"), { childList: true });
// Mantener presionado un mensaje abre un menú para eliminarlo (solo para mí o para todos).
const GROUP_LONG_PRESS_MS = 480;
let groupMessageMenu = null;
let suppressNextGroupClick = false;

function closeGroupMessageMenu() {
  groupMessageMenu?.remove();
  groupMessageMenu = null;
  document.removeEventListener("keydown", onGroupMenuKey);
}
function onGroupMenuKey(event) {
  if (event.key === "Escape") closeGroupMessageMenu();
}

async function deleteGroupMessageForMe(groupId, messageId) {
  if (!activeUser) return;
  try {
    await updateDoc(doc(db, "campusGroups", groupId, "messages", messageId), { hiddenFor: arrayUnion(activeUser.uid) });
  } catch (error) { alert(`No se pudo eliminar el mensaje: ${error.message}`); }
}

async function deleteGroupMessageForAll(groupId, messageId, canDeleteForAll) {
  if (!activeUser) return;
  // Validación en cliente; las reglas de Supabase deben repetir esta comprobación.
  if (!canDeleteForAll) return alert("Solo el autor o un tutor verificado puede eliminar este mensaje para todos.");
  if (!confirm("¿Eliminar este mensaje para todos los integrantes?")) return;
  try {
    await updateDoc(doc(db, "campusGroups", groupId, "messages", messageId), {
      deletedForAll: true,
      deletedBy: activeUser.uid,
      deletedAt: serverTimestamp(),
      text: "",
      imageUrl: deleteField(), image: deleteField(),
      audioUrl: deleteField(), audio: deleteField(), voiceUrl: deleteField(),
    });
  } catch (error) { alert(`No se pudo eliminar el mensaje: ${error.message}`); }
}

function openGroupMessageMenu(messageId, ctx) {
  closeGroupMessageMenu();
  const data = ctx.renderedMessages.get(messageId);
  if (!data || !activeUser || ctx.groupId !== activeGroupChatId) return;
  const canDeleteForAll = data.authorId === activeUser.uid || ctx.canModerate();

  const backdrop = document.createElement("div");
  backdrop.className = "group-message-menu-backdrop";
  const card = document.createElement("div");
  card.className = "group-message-menu";
  card.setAttribute("role", "dialog");
  card.setAttribute("aria-label", "Opciones del mensaje");
  const title = document.createElement("p");
  title.className = "group-message-menu-title";
  title.textContent = "Opciones del mensaje";
  const forMe = document.createElement("button");
  forMe.type = "button";
  forMe.className = "group-message-menu-btn";
  forMe.dataset.action = "me";
  forMe.textContent = "Eliminar para mí";
  card.append(title, forMe);
  if (canDeleteForAll) {
    const forAll = document.createElement("button");
    forAll.type = "button";
    forAll.className = "group-message-menu-btn is-danger";
    forAll.dataset.action = "all";
    forAll.textContent = "Eliminar para todos";
    card.appendChild(forAll);
  }
  backdrop.appendChild(card);
  backdrop.addEventListener("click", (event) => {
    if (event.target === backdrop) return closeGroupMessageMenu();
    const action = event.target.closest("[data-action]")?.dataset.action;
    if (!action) return;
    closeGroupMessageMenu();
    if (action === "me") deleteGroupMessageForMe(ctx.groupId, messageId);
    if (action === "all") deleteGroupMessageForAll(ctx.groupId, messageId, canDeleteForAll);
  });
  document.body.appendChild(backdrop);
  groupMessageMenu = backdrop;
  document.addEventListener("keydown", onGroupMenuKey);
  forMe.focus();
}

function bindGroupMessageGestures(container) {
  if (container.dataset.gesturesBound) return;
  container.dataset.gesturesBound = "true";
  let timer = null;
  let originX = 0;
  let originY = 0;
  const cancel = () => { clearTimeout(timer); timer = null; };
  container.addEventListener("pointerdown", (event) => {
    if (!event.isPrimary || event.button > 0) return;
    // No iniciar la pulsación sobre controles nativos (audio, botones, enlaces).
    if (event.target.closest("audio, video, a, button, input, textarea")) return;
    const row = event.target.closest(".group-chat-message[data-message-id]");
    if (!row || row.classList.contains("is-deleted") || !container.groupMessageContext) return;
    originX = event.clientX;
    originY = event.clientY;
    cancel();
    const messageId = row.dataset.messageId;
    timer = setTimeout(() => {
      timer = null;
      suppressNextGroupClick = true;
      setTimeout(() => { suppressNextGroupClick = false; }, 700);
      navigator.vibrate?.(12);
      openGroupMessageMenu(messageId, container.groupMessageContext);
    }, GROUP_LONG_PRESS_MS);
  });
  // Si el dedo se mueve (desplazamiento) se cancela la pulsación.
  container.addEventListener("pointermove", (event) => {
    if (timer && Math.hypot(event.clientX - originX, event.clientY - originY) > 10) cancel();
  });
  ["pointerup", "pointercancel", "pointerleave"].forEach((type) => container.addEventListener(type, cancel));
  container.addEventListener("scroll", cancel, { passive: true });
  container.addEventListener("contextmenu", (event) => {
    if (event.target.closest(".group-chat-message")) event.preventDefault();
  });
  // Evita que la pulsación prolongada dispare el clic de ver imagen o reproducir audio.
  container.addEventListener("click", (event) => {
    if (!suppressNextGroupClick) return;
    suppressNextGroupClick = false;
    event.preventDefault();
    event.stopPropagation();
  }, true);
}

function groupColor(uid) {
  let hash = 0;
  for (const character of String(uid || "")) hash = (hash * 31 + character.charCodeAt(0)) >>> 0;
  return `hsl(${hash % 360} 72% 42%)`;
}

async function getGroupUsers() {
  if (groupUsersCache) return groupUsersCache;
  const snap = await getDocs(collection(db, "users"));
  groupUsersCache = snap.docs.map((item) => {
    const data = item.data();
    return {
      uid: item.id,
      name: displayName(data),
      username: data.username || "",
      career: data.profile?.career || data.career || "",
      semester: data.profile?.semester || data.semester || "",
    };
  });
  return groupUsersCache;
}

function stopGroupChat() {
  if (unsubscribeGroupMessages) unsubscribeGroupMessages();
  unsubscribeGroupMessages = null;
  activeGroupChatId = "";
}

function closeGroupChat() {
  closeGroupMessageMenu();
  stopGroupChat();
  if (activeGroupRecorder && activeGroupRecorder.state !== "inactive") activeGroupRecorder.stop();
  activeGroupMediaStream?.getTracks().forEach((track) => track.stop());
    activeGroupRecorder = null;
  activeGroupMediaStream = null;
  if (activeGroupChatPanel) {
    const imagePreview = activeGroupChatPanel.querySelector(".group-chat-image-preview");
    const audioPreview = activeGroupChatPanel.querySelector(".group-chat-audio-preview");
    if (imagePreview?.src.startsWith("blob:")) URL.revokeObjectURL(imagePreview.src);
    if (audioPreview?.src.startsWith("blob:")) URL.revokeObjectURL(audioPreview.src);
    activeGroupChatPanel.querySelector(".group-chat-form")?.reset();
    imagePreview?.removeAttribute("src");
    imagePreview?.classList.add("hidden");
    audioPreview?.pause();
    audioPreview?.removeAttribute("src");
    audioPreview?.classList.add("hidden");
    activeGroupChatPanel.querySelector(".group-chat-clear-image")?.classList.add("hidden");
    activeGroupChatPanel.querySelector(".group-chat-clear-audio")?.classList.add("hidden");
    const status = activeGroupChatPanel.querySelector(".group-chat-media-status");
    if (status) status.textContent = "";
  }
  if (activeGroupChatPanel && activeGroupChatOrigin) {
    activeGroupChatOrigin.appendChild(activeGroupChatPanel);
    activeGroupChatPanel.classList.add("hidden");
  }
  activeGroupChatPanel = null;
  activeGroupChatOrigin = null;
  $("messagesSection")?.classList.remove("group-chat-open");
}

let activeGroupChatPanel = null;
let activeGroupChatOrigin = null;

const uploadGroupChatMedia = async (file, resourceType) =>
  (await uploadMedia(file, resourceType === "image" ? "image" : "audio")).secure_url;

// Devuelve los IDs de los integrantes del grupo que son tutores verificados (users.tutorVerified).
async function findVerifiedTutorIds(memberIds) {
  const snaps = await Promise.all(memberIds.map((uid) => getDoc(doc(db, "users", uid)).catch(() => null)));
  return memberIds.filter((uid, index) => snaps[index]?.exists() && snaps[index].data().tutorVerified === true);
}

function openGroupChat(groupId, groupName, container) {
  closeGroupChat();
  const chat = container.querySelector(".group-chat-panel");
  if (!chat) return;
  activeGroupChatPanel = chat;
  activeGroupChatOrigin = container;
  chat.classList.remove("hidden");
  $("messagesSection")?.appendChild(chat);
  $("messagesSection")?.classList.add("group-chat-open");
  activeGroupChatId = groupId;
  const messages = chat.querySelector(".group-chat-messages");
  bindGroupMessageGestures(messages);
  const chatTitle = chat.querySelector(".group-chat-title");
  chatTitle.textContent = groupName;
    // Estado de privacidad del chat: tutores del grupo y respuesta privada activa (si el tutor responde a un estudiante).
  const groupPrivacy = { isTutor: false, tutorIds: [], target: null };
  let lastGroupSnapshot = null;
  // Datos de los mensajes renderizados y permisos, usados por el menú de mantener presionado.
  const renderedMessages = new Map();
  messages.groupMessageContext = { groupId, renderedMessages, canModerate: () => groupPrivacy.isTutor };
  // Un mensaje privado solo se muestra al remitente y a los destinatarios listados en visibleTo.
  const canSeeGroupMessage = (data) => {
    if (!data.onlyForTutor) return true;
    const uid = activeUser?.uid;
    if (!uid) return false;
    const visible = Array.isArray(data.visibleTo) ? data.visibleTo : [data.senderId, ...(data.allowedTutorIds || [])];
    return visible.includes(uid);
  };
  const renderGroupMessages = (snapshot) => {
    lastGroupSnapshot = snapshot;
    if (activeGroupChatId !== groupId) return;
    messages.replaceChildren();
      if (snapshot.empty) appendEmpty(messages, "Aún no hay mensajes en este grupo.");
            snapshot.forEach((item) => {
                const data = item.data();
        if (!canSeeGroupMessage(data)) return;
        if (data.hiddenFor?.includes(activeUser?.uid)) return;
        renderedMessages.set(item.id, data);
        const row = document.createElement("article");
        row.dataset.messageId = item.id;
        if (data.deletedForAll) {
          row.className = `group-chat-message is-deleted${data.authorId === activeUser?.uid ? " is-own" : ""}`;
          const deletedText = document.createElement("small");
          deletedText.className = "group-chat-deleted";
          deletedText.textContent = "🚫 Mensaje eliminado";
          row.appendChild(deletedText);
          messages.appendChild(row);
          return;
        }
        row.className = `group-chat-message${data.authorId === activeUser?.uid ? " is-own" : ""}`;
        const author = document.createElement("small");
        author.className = "group-chat-author";
        author.textContent = data.authorName || "Estudiante";
        author.style.color = groupColor(data.authorId);
                const body = document.createElement("div");
        body.className = "group-chat-message-content";
        if (data.text) {
          const text = document.createElement("div");
          text.className = "group-chat-message-text";
          text.textContent = data.text;
          body.appendChild(text);
        }
        const imageUrl = data.imageUrl || data.image;
        if (imageUrl) {
          const image = document.createElement("img");
          image.className = "group-chat-image";
          image.src = imageUrl;
          image.alt = `Imagen enviada por ${data.authorName || "Estudiante"}`;
          image.loading = "lazy";
          image.addEventListener("click", () => window.open(imageUrl, "_blank", "noopener,noreferrer"));
          body.appendChild(image);
        }
        const audioUrl = data.audioUrl || data.audio || data.voiceUrl;
        if (audioUrl) {
          const audio = document.createElement("audio");
          audio.className = "group-chat-audio";
          audio.controls = true;
          audio.preload = "metadata";
          audio.src = audioUrl;
          body.appendChild(audio);
        }
                if (data.onlyForTutor) {
          row.classList.add("is-private");
          if (groupPrivacy.isTutor) row.classList.add("is-tutor-view");
          const badge = document.createElement("span");
          badge.className = "group-private-badge";
          badge.textContent = "🔒 Privado · Solo tutor";
          badge.title = "Este mensaje solo es visible para el remitente y el tutor verificado";
          row.append(badge);
        }
        row.append(author, body);
        // El tutor puede responder en privado al estudiante que le escribió.
        if (data.onlyForTutor && groupPrivacy.isTutor && data.senderId !== activeUser?.uid) {
          const replyBtn = document.createElement("button");
          replyBtn.type = "button";
          replyBtn.className = "group-private-reply-btn";
          replyBtn.textContent = "↩ Responder en privado";
          replyBtn.addEventListener("click", () => {
            groupPrivacy.target = { uid: data.senderId, name: data.authorName || "Estudiante" };
            refreshPrivateBar();
            input.focus();
          });
          row.append(replyBtn);
        }
        messages.appendChild(row);
      });
            messages.scrollTop = messages.scrollHeight;
      // Si llegamos desde una notificación privada, enfoca y resalta ese mensaje.
      if (pendingFocusMessageId) {
        const target = messages.querySelector(`[data-message-id="${CSS.escape(pendingFocusMessageId)}"]`);
        if (target) {
          target.scrollIntoView({ block: "center", behavior: "smooth" });
          target.classList.add("is-highlight");
          setTimeout(() => target.classList.remove("is-highlight"), 2400);
          pendingFocusMessageId = "";
        }
      }
  };
  unsubscribeGroupMessages = onSnapshot(
    query(collection(db, "campusGroups", groupId, "messages"), orderBy("createdAt", "asc"), limit(150)),
    renderGroupMessages,
    (error) => appendEmpty(messages, `No se pudo cargar el chat: ${error.message}`),
  );
        const form = chat.querySelector(".group-chat-form");
  const input = chat.querySelector(".group-chat-input");

  // Barra compacta sobre el formulario: opción "Solo para el tutor" o respuesta privada del tutor.
  chat.querySelector(".group-private-bar")?.remove();
  const privateBar = document.createElement("div");
  privateBar.className = "group-private-bar hidden";
  privateBar.innerHTML = '<label class="group-private-chip" title="Solo el tutor verificado verá este mensaje"><input type="checkbox" class="group-private-toggle" aria-label="Enviar solo al tutor"><span>🔒 Solo para el tutor</span></label><span class="group-private-reply" hidden><span class="group-private-reply-text"></span><button type="button" class="group-private-reply-clear" aria-label="Cancelar respuesta privada">×</button></span>';
  form.insertAdjacentElement("beforebegin", privateBar);
  const privateToggle = privateBar.querySelector(".group-private-toggle");
  const privateChip = privateBar.querySelector(".group-private-chip");
  const replyBox = privateBar.querySelector(".group-private-reply");
  const replyText = privateBar.querySelector(".group-private-reply-text");
  const refreshPrivateBar = () => {
    const hasReply = Boolean(groupPrivacy.target);
    const canChoose = groupPrivacy.tutorIds.length > 0 && !groupPrivacy.isTutor;
    privateChip.hidden = hasReply || !canChoose;
    replyBox.hidden = !hasReply;
    replyText.textContent = hasReply ? `↩ Privado para ${groupPrivacy.target.name}` : "";
    privateBar.classList.toggle("hidden", !hasReply && !canChoose);
  };
  privateBar.querySelector(".group-private-reply-clear").onclick = () => {
    groupPrivacy.target = null;
    refreshPrivateBar();
  };
  // Carga los tutores del grupo y si el usuario actual es tutor; después vuelve a pintar los mensajes.
  const refreshGroupTutors = async () => {
    try {
      const groupSnap = await getDoc(doc(db, "campusGroups", groupId));
      const tutors = await findVerifiedTutorIds(groupSnap.data()?.memberIds || []);
      if (activeGroupChatId !== groupId) return;
      groupPrivacy.isTutor = tutors.includes(activeUser?.uid);
      groupPrivacy.tutorIds = tutors.filter((uid) => uid !== activeUser?.uid);
      refreshPrivateBar();
      if (lastGroupSnapshot) renderGroupMessages(lastGroupSnapshot);
    } catch (error) {
      console.warn("No se pudo cargar la información de tutores del grupo:", error);
    }
  };
  refreshPrivateBar();
  refreshGroupTutors();
  const imageInput = chat.querySelector(".group-chat-image-input");
  const imagePreview = chat.querySelector(".group-chat-image-preview");
  const audioPreview = chat.querySelector(".group-chat-audio-preview");
  const recordButton = chat.querySelector(".group-chat-record");
  const mediaStatus = chat.querySelector(".group-chat-media-status");
  let selectedImage = null;
  let recordedAudio = null;
  let recordingLimitTimer = null;

  imageInput.onchange = () => {
    const file = imageInput.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/") || file.size > 10 * 1024 * 1024) {
      imageInput.value = "";
      mediaStatus.textContent = "Elige una imagen de hasta 10 MB.";
      return;
    }
    selectedImage = file;
    if (imagePreview.src.startsWith("blob:")) URL.revokeObjectURL(imagePreview.src);
    imagePreview.src = URL.createObjectURL(file);
    imagePreview.classList.remove("hidden");
    chat.querySelector(".group-chat-clear-image").classList.remove("hidden");
    mediaStatus.textContent = `Imagen lista: ${file.name}`;
  };
  chat.querySelector(".group-chat-clear-image").onclick = () => {
    selectedImage = null;
    imageInput.value = "";
    if (imagePreview.src.startsWith("blob:")) URL.revokeObjectURL(imagePreview.src);
    imagePreview.removeAttribute("src");
    imagePreview.classList.add("hidden");
    chat.querySelector(".group-chat-clear-image").classList.add("hidden");
    mediaStatus.textContent = "";
  };
  chat.querySelector(".group-chat-clear-audio").onclick = () => {
    recordedAudio = null;
    audioPreview.pause();
    if (audioPreview.src.startsWith("blob:")) URL.revokeObjectURL(audioPreview.src);
    audioPreview.removeAttribute("src");
    audioPreview.classList.add("hidden");
    chat.querySelector(".group-chat-clear-audio").classList.add("hidden");
    mediaStatus.textContent = "";
  };
  recordButton.onclick = async () => {
    if (activeGroupRecorder?.state === "recording") {
      activeGroupRecorder.stop();
      recordButton.textContent = "🎙 Grabar audio";
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
      mediaStatus.textContent = "Este navegador no permite grabar audio.";
      return;
    }
    let recordingStream;
    try {
      recordingStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (activeGroupChatId !== groupId) {
        recordingStream.getTracks().forEach((track) => track.stop());
        return;
      }
      activeGroupMediaStream = recordingStream;
      const recorder = new MediaRecorder(recordingStream);
      activeGroupRecorder = recorder;
      const chunks = [];
      recorder.ondataavailable = (event) => { if (event.data.size) chunks.push(event.data); };
      recorder.onstop = () => {
        clearTimeout(recordingLimitTimer);
        recordingStream.getTracks().forEach((track) => track.stop());
        if (activeGroupMediaStream === recordingStream) activeGroupMediaStream = null;
        if (chunks.length && activeGroupChatId === groupId) {
          recordedAudio = new Blob(chunks, { type: recorder.mimeType || "audio/webm" });
          audioPreview.src = URL.createObjectURL(recordedAudio);
          audioPreview.classList.remove("hidden");
          chat.querySelector(".group-chat-clear-audio").classList.remove("hidden");
          mediaStatus.textContent = "Audio listo para enviar.";
        }
        if (activeGroupRecorder === recorder) activeGroupRecorder = null;
        recordButton.textContent = "🎙 Grabar audio";
      };
      recorder.start();
      recordingLimitTimer = setTimeout(() => {
        if (recorder.state === "recording") recorder.stop();
        recordButton.textContent = "🎙 Grabar audio";
        mediaStatus.textContent = "Grabación detenida al llegar a 60 segundos.";
      }, 60000);
      recordButton.textContent = "■ Detener grabación";
      mediaStatus.textContent = "Grabando… vuelve a pulsar para detener (máximo 60 segundos).";
    } catch (error) {
      mediaStatus.textContent = `No se pudo acceder al micrófono: ${error.message}`;
      recordingStream?.getTracks().forEach((track) => track.stop());
      if (activeGroupMediaStream === recordingStream) activeGroupMediaStream = null;
      activeGroupRecorder = null;
    }
  };

  form.onsubmit = async (event) => {
    event.preventDefault();
    const text = escapeText(input.value);
    if ((!text && !selectedImage && !recordedAudio) || !activeUser || activeGroupChatId !== groupId) return;
    const send = form.querySelector("button[type='submit']");
    send.disabled = true;
    try {
      const groupSnap = await getDoc(doc(db, "campusGroups", groupId));
      if (!groupSnap.exists() || !(groupSnap.data().memberIds || []).includes(activeUser.uid)) {
        throw new Error("Ya no perteneces a este grupo.");
      }
      const userSnap = await getDoc(doc(db, "users", activeUser.uid));
      const media = {};
      if (selectedImage) media.imageUrl = await uploadGroupChatMedia(selectedImage, "image");
      if (recordedAudio) {
        if (recordedAudio.size > 15 * 1024 * 1024) throw new Error("El audio supera el límite de 15 MB.");
        const extension = recordedAudio.type.includes("mp4") ? "m4a" : recordedAudio.type.includes("ogg") ? "ogg" : "webm";
        const audioFile = new File([recordedAudio], `audio-grupo-${Date.now()}.${extension}`, { type: recordedAudio.type || "audio/webm" });
        media.audioUrl = await uploadGroupChatMedia(audioFile, "video");
      }
            // Metadatos de privacidad: solo remitente y tutores (o el estudiante destinatario de una respuesta privada).
      const wantsPrivate = Boolean(groupPrivacy.target) || Boolean(privateToggle.checked && !groupPrivacy.isTutor);
      let privacy = {};
      if (wantsPrivate) {
        if (groupPrivacy.target) {
          if (!groupPrivacy.isTutor) throw new Error("Solo el tutor puede responder en privado.");
          privacy = {
            onlyForTutor: true, senderId: activeUser.uid, allowedTutorIds: [activeUser.uid],
            privateToUid: groupPrivacy.target.uid, visibleTo: [activeUser.uid, groupPrivacy.target.uid],
          };
        } else {
          const tutorIds = await findVerifiedTutorIds(groupSnap.data().memberIds || []);
          const others = tutorIds.filter((uid) => uid !== activeUser.uid);
          if (!others.length) throw new Error("Este grupo no tiene tutores verificados.");
          privacy = { onlyForTutor: true, senderId: activeUser.uid, allowedTutorIds: others, visibleTo: [activeUser.uid, ...others] };
        }
      }
      const authorName = userSnap.exists() ? displayName(userSnap.data()) : activeUser.displayName || "Estudiante";
      const messageRef = await addDoc(collection(db, "campusGroups", groupId, "messages"), {
        authorId: activeUser.uid,
        authorName,
        text,
        ...media,
        ...privacy,
        createdAt: serverTimestamp(),
      });
      // Aviso genérico a los tutores (sin contenido ni nombre del mensaje privado).
      if (privacy.onlyForTutor && !groupPrivacy.target) {
        const groupTitle = chat.querySelector(".group-chat-title")?.textContent || "grupo";
        const notifyText = `Tienes un mensaje privado nuevo en el grupo “${groupTitle}”.`;
        await Promise.allSettled(privacy.allowedTutorIds.map((uid) => addDoc(collection(db, "notifications"), {
          to: uid, userId: uid, recipientId: uid, from: activeUser.uid, senderId: activeUser.uid,
          type: "group_private_message", message: notifyText, text: notifyText, groupId, messageId: messageRef.id,
          read: false, createdAt: serverTimestamp(),
        })));
      }
      input.value = "";
      privateToggle.checked = false;
      groupPrivacy.target = null;
      refreshPrivateBar();
      selectedImage = null;
      recordedAudio = null;
      imageInput.value = "";
      if (imagePreview.src.startsWith("blob:")) URL.revokeObjectURL(imagePreview.src);
      imagePreview.removeAttribute("src");
      imagePreview.classList.add("hidden");
      chat.querySelector(".group-chat-clear-image").classList.add("hidden");
      audioPreview.pause();
      if (audioPreview.src.startsWith("blob:")) URL.revokeObjectURL(audioPreview.src);
      audioPreview.removeAttribute("src");
      audioPreview.classList.add("hidden");
      chat.querySelector(".group-chat-clear-audio").classList.add("hidden");
      mediaStatus.textContent = "";
    } catch (error) { alert(`No se pudo enviar el mensaje: ${error.message}`); }
    finally { send.disabled = false; }
  };
  input.focus();
}

// Carga los grupos, prepara las acciones de membresía y enlaza cada grupo con su chat.
async function loadGroups() {
  const list = $("groupsList");
  if (!activeUser || !list) return;
  closeGroupChat();
  list.replaceChildren();
  const conversationList = $("usersInMessages");
  groupConversationEntries.clear();
  conversationList?.querySelectorAll(".group-conversation-item").forEach((entry) => entry.remove());
  try {
    const snap = await getDocs(query(collection(db, "campusGroups"), orderBy("createdAt", "desc"), limit(50)));
    if (snap.empty) return appendEmpty(list, "Aún no hay grupos.");
    for (const item of snap.docs) {
      const group = item.data();
      // Los chats de CIPAS solo se muestran dentro de "Grupos de CIPAS" (para sus integrantes).
      if (group.cipaId || group.type === "cipas") continue;
      const members = group.memberIds || [];
      const isMember = members.includes(activeUser.uid);
      const isCreator = group.createdBy === activeUser.uid;
      if (isMember && conversationList) {
        const groupEntry = document.createElement("button");
        groupEntry.type = "button";
        groupEntry.className = "group-conversation-item";
        groupEntry.dataset.groupId = item.id;
        const groupEntryName = document.createElement("strong");
        groupEntryName.textContent = group.name || "Grupo";
        const groupEntryMeta = document.createElement("small");
        groupEntryMeta.textContent = `Chat grupal · ${members.length} integrantes`;
        groupEntry.append(groupEntryName, groupEntryMeta);
        groupEntry.onclick = () => openGroupChat(item.id, group.name || "Grupo", card);
        groupConversationEntries.set(item.id, groupEntry);
        conversationList.appendChild(groupEntry);
      }
      const card = document.createElement("article");
      card.className = "campus-list-item messages-group-card";
      card.dataset.groupId = item.id;
      const heading = document.createElement("div");
      heading.className = "messages-group-heading";
      const title = document.createElement("strong");
      title.textContent = group.name || "Grupo";
      const menuButton = document.createElement("button");
      menuButton.type = "button";
      menuButton.className = "group-menu-toggle";
      menuButton.textContent = "°°°";
      menuButton.setAttribute("aria-label", `Opciones de ${group.name || "grupo"}`);
      heading.append(title, menuButton);
                  const category = document.createElement("div");
      category.className = "group-chip-row";
      const addChip = (text, kind) => {
        const chip = document.createElement("span");
        chip.className = `group-chip group-chip-${kind}`;
        chip.textContent = text;
        category.appendChild(chip);
      };
      if (group.career && group.semester) {
        addChip(group.career, "career");
        addChip(group.semester, "semester");
      } else {
        addChip(group.category || "—", "career");
      }
      addChip(`${members.length} integrantes`, "members");
      const controls = document.createElement("div");
      controls.className = "messages-group-actions";
      const join = document.createElement("button");
      join.type = "button";
      join.textContent = isCreator ? "Grupo creado por ti" : isMember ? "Abandonar grupo" : "Unirme";
      join.disabled = isCreator;
      join.className = isMember && !isCreator ? "group-leave-btn" : "group-join-btn";
      join.onclick = async () => {
        join.disabled = true;
        try {
          await runTransaction(db, async (transaction) => {
            const ref = doc(db, "campusGroups", item.id);
            const fresh = await transaction.get(ref);
            if (!fresh.exists()) throw new Error("El grupo ya no existe.");
            const latest = new Set(fresh.data().memberIds || []);
            if (latest.has(activeUser.uid)) {
              if (fresh.data().createdBy === activeUser.uid) throw new Error("La persona creadora no puede abandonar el grupo; elimínalo si ya no se usará.");
              latest.delete(activeUser.uid);
            } else latest.add(activeUser.uid);
            transaction.update(ref, { memberIds: [...latest] });
          });
          loadGroups();
        } catch (error) { alert(`No se pudo actualizar el grupo: ${error.message}`); }
        finally { join.disabled = false; }
      };
      controls.appendChild(join);
      const chatButton = document.createElement("button");
      chatButton.type = "button";
      chatButton.textContent = "Abrir chat";
      chatButton.disabled = !isMember;
      chatButton.className = "group-open-btn";
      chatButton.onclick = () => openGroupChat(item.id, group.name || "Grupo", card);
      controls.appendChild(chatButton);

      const menu = document.createElement("div");
      menu.className = "group-management-menu hidden";
      const memberSearch = document.createElement("input");
      memberSearch.type = "search";
      memberSearch.placeholder = "Buscar persona por nombre";
      memberSearch.setAttribute("aria-label", "Buscar miembro por nombre");
      const suggestions = document.createElement("div");
      suggestions.className = "group-member-suggestions";
      const addMember = document.createElement("button");
      addMember.type = "button";
      addMember.textContent = "Añadir miembro";
      addMember.disabled = true;
      let selectedMember = null;
      memberSearch.oninput = async () => {
        selectedMember = null;
        addMember.disabled = true;
        suggestions.replaceChildren();
        const term = memberSearch.value.trim().toLocaleLowerCase();
        if (term.length < 2) return;
        try {
          const users = await getGroupUsers();
          users.filter((person) => person.uid !== activeUser.uid && !members.includes(person.uid)
            && `${person.name} ${person.username}`.toLocaleLowerCase().includes(term))
            .slice(0, 6).forEach((person) => {
              const option = document.createElement("button");
              option.type = "button";
              option.textContent = person.name + (person.username ? ` · @${person.username}` : "");
              option.onclick = () => {
                selectedMember = person;
                memberSearch.value = person.name;
                addMember.disabled = false;
                suggestions.replaceChildren();
              };
              suggestions.appendChild(option);
            });
          if (!suggestions.childElementCount) appendEmpty(suggestions, "No se encontraron personas.");
        } catch (error) { appendEmpty(suggestions, `No se pudieron buscar usuarios: ${error.message}`); }
      };
      addMember.onclick = async () => {
        if (!selectedMember) return;
        addMember.disabled = true;
        try {
          await runTransaction(db, async (transaction) => {
            const ref = doc(db, "campusGroups", item.id);
            const fresh = await transaction.get(ref);
            if (!fresh.exists()) throw new Error("El grupo ya no existe.");
            if (fresh.data().createdBy !== activeUser.uid) throw new Error("Solo la persona creadora puede añadir miembros.");
            const nextMembers = new Set(fresh.data().memberIds || []);
            nextMembers.add(selectedMember.uid);
            transaction.update(ref, { memberIds: [...nextMembers] });
          });
          loadGroups();
        } catch (error) { addMember.disabled = false; alert(`No se pudo añadir al miembro: ${error.message}`); }
      };
      menuButton.onclick = () => menu.classList.toggle("hidden");
      if (isCreator) {
        const renameInput = document.createElement("input");
        renameInput.type = "text";
        renameInput.maxLength = 60;
        renameInput.value = group.name || "";
        renameInput.placeholder = "Nombre del grupo";
        renameInput.setAttribute("aria-label", "Nombre del grupo");
        const renameGroup = document.createElement("button");
        renameGroup.type = "button";
        renameGroup.textContent = "Guardar nombre";
        renameGroup.onclick = async () => {
          const nextName = escapeText(renameInput.value);
          if (!nextName) return alert("Escribe un nombre para el grupo.");
          renameGroup.disabled = true;
          try {
            await updateDoc(doc(db, "campusGroups", item.id), { name: nextName });
            loadGroups();
          } catch (error) { alert(`No se pudo cambiar el nombre: ${error.message}`); }
          finally { renameGroup.disabled = false; }
        };
        menu.append(renameInput, renameGroup, memberSearch, suggestions, addMember);
        const removeGroup = document.createElement("button");
        removeGroup.type = "button";
        removeGroup.className = "danger-action";
        removeGroup.textContent = "Eliminar grupo";
        removeGroup.onclick = async () => {
          if (!confirm(`¿Eliminar el grupo “${group.name || "Grupo"}” para todos?`)) return;
          try {
            const messageSnap = await getDocs(collection(db, "campusGroups", item.id, "messages"));
            await Promise.all(messageSnap.docs.map((message) => deleteDoc(message.ref)));
            await deleteDoc(doc(db, "campusGroups", item.id));
            loadGroups();
          } catch (error) { alert(`No se pudo eliminar el grupo: ${error.message}`); }
        };
        menu.appendChild(removeGroup);
      } else if (isMember) {
        const leave = document.createElement("button");
        leave.type = "button";
        leave.textContent = "Abandonar grupo";
        leave.onclick = () => join.click();
        menu.appendChild(leave);
      }
      const chat = document.createElement("section");
      chat.className = "group-chat-panel hidden";
      chat.innerHTML = '<header class="group-chat-header"><button class="group-chat-back" type="button" aria-label="Volver a conversaciones">‹</button><strong class="group-chat-title"></strong></header><div class="group-chat-messages" aria-live="polite"></div><div class="group-chat-attachment-preview"><img class="group-chat-image-preview hidden" alt="Vista previa de imagen"><audio class="group-chat-audio-preview hidden" controls></audio><button class="group-chat-clear-image hidden" type="button">Quitar imagen</button><button class="group-chat-clear-audio hidden" type="button">Quitar audio</button><small class="group-chat-media-status" role="status" aria-live="polite"></small></div><form class="group-chat-form"><label class="group-chat-attach" title="Enviar imagen" aria-label="Enviar imagen">🖼<input class="group-chat-image-input" type="file" accept="image/*"></label><button class="group-chat-record" type="button" aria-label="Grabar audio">🎙</button><input class="group-chat-input" maxlength="2000" autocomplete="off" placeholder="Escribe un mensaje…" aria-label="Mensaje al grupo"><button type="submit">Enviar</button></form>';
      chat.querySelector(".group-chat-back").onclick = closeGroupChat;
      card.append(heading, category, controls, menu, chat);
      // Indicador discreto si el grupo tiene tutores verificados; un fallo no afecta la tarjeta.
      findVerifiedTutorIds(members).then((tutors) => {
        if (!tutors.length || !card.isConnected || card.querySelector(".group-tutor-chip")) return;
        const tutorChip = document.createElement("span");
        tutorChip.className = "group-tutor-chip";
        tutorChip.textContent = "✓ Tutor verificado";
        category.appendChild(tutorChip);
      }).catch(() => {});
      list.appendChild(card);
    }
  } catch (error) { appendEmpty(list, `No se pudieron cargar grupos: ${error.message}`); }
}
$("groupForm")?.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!activeUser) return;
  const name = escapeText($("groupName").value);
  const career = escapeText($("groupCareer").value);
  const semester = escapeText($("groupSemester").value);
  if (!name || !career || !semester) return;
  try {
    groupUsersCache = null;
    const matchingUsers = (await getGroupUsers()).filter((person) =>
      person.career === career && person.semester === semester
    );
    const memberIds = [...new Set([activeUser.uid, ...matchingUsers.map((person) => person.uid)])];
    const creatorSnap = await getDoc(doc(db, "users", activeUser.uid));
    const creatorName = creatorSnap.exists() ? displayName(creatorSnap.data()) : activeUser.displayName || "Estudiante";
    const groupRef = await addDoc(collection(db, "campusGroups"), {
      name, career, semester, type: "academic", category: `${career} · ${semester}`,
      createdBy: activeUser.uid, memberIds, createdAt: serverTimestamp(),
    });
    event.target.reset();
    loadGroups();

    const addedIds = memberIds.filter((uid) => uid !== activeUser.uid);
    try {
      await Promise.all(addedIds.map((uid) => addDoc(collection(db, "notifications"), {
        to: uid,
        userId: uid,
        recipientId: uid,
        from: activeUser.uid,
        senderId: activeUser.uid,
        type: "group_added",
        message: `${creatorName} te añadió al grupo “${name}” (${career}, ${semester}).`,
        text: `${creatorName} te añadió al grupo “${name}” (${career}, ${semester}).`,
        groupId: groupRef.id,
        read: false,
        createdAt: serverTimestamp(),
        timestamp: serverTimestamp(),
      })));
    } catch (notificationError) {
      console.warn("El grupo se creó, pero no se pudieron guardar todas las notificaciones:", notificationError);
      alert("El grupo se creó, pero no se pudieron enviar todas las notificaciones a sus integrantes.");
    }
  } catch (error) { alert(`No se pudo crear el grupo: ${error.message}`); }
});
$("btnMessages")?.addEventListener("click", loadGroups);

// Abre el chat grupal desde una notificación de mensaje privado y resalta el mensaje.
window.openCampusGroupFromNotification = async (groupId, messageId = "") => {
  if (!activeUser || !groupId) return;
  pendingFocusMessageId = messageId || "";
  await loadGroups();
  const card = $("groupsList")?.querySelector(`.messages-group-card[data-group-id="${CSS.escape(groupId)}"]`);
  if (!card) return;
  const name = card.querySelector(".messages-group-heading strong")?.textContent || "Grupo";
  openGroupChat(groupId, name, card);
};

// Consulta próximos eventos y crea sus controles de recordatorio y eliminación según la autoría.
async function loadEvents() {
  const list = $("eventsList");
  if (!activeUser || !list) return;
  list.replaceChildren();
  try {
    const snap = await getDocs(query(collection(db, "campusEvents"), orderBy("startsAt", "asc"), limit(40)));
    const upcoming = snap.docs.map((item) => ({ id: item.id, ...item.data() }))
      .filter((item) => item.startsAt?.toMillis?.() > Date.now());
    if (!upcoming.length) return appendEmpty(list, "No hay próximos eventos.");
    upcoming.forEach((item) => {
      const card = document.createElement("article");
      card.className = "campus-list-item";
      const title = document.createElement("strong");
      title.textContent = item.title || "Evento";
      const description = document.createElement("p");
      description.textContent = item.description || "";
      const date = document.createElement("small");
      date.textContent = new Date(item.startsAt.toMillis()).toLocaleString();
      const reminder = document.createElement("button");
      reminder.type = "button";
      reminder.textContent = reminderTimers.has(item.id) ? "Recordatorio activado" : "Recordarme 30 min antes";
      reminder.onclick = async () => {
        const reminderAt = item.startsAt.toMillis() - 30 * 60 * 1000;
        if (reminderAt <= Date.now()) return alert("El recordatorio de este evento ya pasó.");
        try {
          const AudioContextClass = window.AudioContext || window.webkitAudioContext;
          if (AudioContextClass) {
            reminderAudioContext ||= new AudioContextClass();
            if (reminderAudioContext.state === "suspended") await reminderAudioContext.resume();
          }
        } catch (error) { console.warn("No se pudo preparar el sonido del recordatorio:", error); }
        if ("Notification" in window && Notification.permission === "default") await Notification.requestPermission();
        const oldTimer = reminderTimers.get(item.id);
        if (oldTimer) clearTimeout(oldTimer);
        const delay = reminderAt - Date.now();
        if (delay <= 2147483647) {
          const timer = setTimeout(() => {
            if (document.visibilityState === "visible") playReminderSound();
            else if ("Notification" in window && Notification.permission === "granted") {
              new Notification("Recordatorio universitario", { body: item.title });
            }
            reminderTimers.delete(item.id);
            reminder.textContent = "Recordarme 30 min antes";
          }, delay);
          reminderTimers.set(item.id, timer);
          reminder.textContent = "Recordatorio activado";
        } else alert("El evento está muy lejos para programar un recordatorio local. Vuelve a activarlo más cerca de la fecha.");
      };
      card.append(title, description, date, reminder);
      if (item.createdBy === activeUser.uid) {
        const removeEvent = document.createElement("button");
        removeEvent.type = "button";
        removeEvent.className = "danger-action";
        removeEvent.textContent = "Eliminar";
        removeEvent.setAttribute("aria-label", `Eliminar evento ${item.title || "Evento"}`);
        removeEvent.onclick = async () => {
          if (!confirm(`¿Eliminar el evento “${item.title || "Evento"}”?`)) return;
          removeEvent.disabled = true;
          try {
            const timer = reminderTimers.get(item.id);
            if (timer) clearTimeout(timer);
            reminderTimers.delete(item.id);
            await deleteDoc(doc(db, "campusEvents", item.id));
            await loadEvents();
          } catch (error) {
            removeEvent.disabled = false;
            alert(`No se pudo eliminar el evento: ${error.message}`);
          }
        };
        card.appendChild(removeEvent);
      }
      list.appendChild(card);
    });
  } catch (error) { appendEmpty(list, `No se pudieron cargar eventos: ${error.message}`); }
}
$("eventForm")?.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!activeUser) return;
  const title = escapeText($("eventTitle").value);
  const date = new Date($("eventDate").value);
  if (!title || !Number.isFinite(date.getTime()) || date.getTime() <= Date.now()) return alert("Elige una fecha futura válida.");
  try {
    await addDoc(collection(db, "campusEvents"), {
      title, description: escapeText($("eventDescription").value),
      createdBy: activeUser.uid, startsAt: date, createdAt: serverTimestamp(),
    });
    event.target.reset();
    loadEvents();
  } catch (error) { alert(`No se pudo programar el evento: ${error.message}`); }
});

function appendEmpty(parent, text) {
  const message = document.createElement("p");
  message.className = "campus-empty";
  message.textContent = text;
  parent.appendChild(message);
}
function refreshCampusLists() { loadStories(); loadEvents(); }

// Inserta una encuesta en una publicación y guarda cada voto sin permitir más de uno por persona.
async function mountPoll(postElement, suppliedPoll = null) {
  const postId = postElement.dataset.postId;
  if (!postId || postElement.dataset.pollLoaded) return;
  postElement.dataset.pollLoaded = "pending";
  try {
    let poll = suppliedPoll;
    if (!poll) {
      const snap = await getDoc(doc(db, "posts", postId));
      poll = snap.exists() ? snap.data().poll : null;
    }
    if (!poll || !Array.isArray(poll.options) || poll.options.length < 2) {
      postElement.dataset.pollLoaded = "no";
      return;
    }
    postElement.dataset.pollLoaded = "yes";
    const box = document.createElement("section");
    box.className = "post-poll";
    const title = document.createElement("h4");
    title.textContent = poll.question || "Encuesta";
    box.appendChild(title);
    const voters = poll.voters || {};
    const counts = Array.isArray(poll.votes) ? poll.votes : poll.options.map((_, index) => poll.votes?.[String(index)] || 0);
    const total = counts.reduce((sum, number) => sum + Number(number || 0), 0);
    poll.options.forEach((option, index) => {
      const voteButton = document.createElement("button");
      voteButton.type = "button";
      voteButton.className = "post-poll-option";
      voteButton.textContent = `${option} · ${counts[index] || 0}${total ? ` (${Math.round((counts[index] || 0) * 100 / total)}%)` : ""}`;
      voteButton.disabled = Boolean(voters[activeUser?.uid]);
      voteButton.onclick = async () => {
        if (!activeUser) return alert("Inicia sesión para votar.");
        voteButton.disabled = true;
        try {
          await runTransaction(db, async (transaction) => {
            const ref = doc(db, "posts", postId);
            const fresh = await transaction.get(ref);
            if (!fresh.exists()) throw new Error("La publicación ya no existe.");
            const freshPoll = fresh.data().poll;
            const freshVoters = freshPoll.voters || {};
            if (freshVoters[activeUser.uid] !== undefined) return;
            freshVoters[activeUser.uid] = index;
            const freshVotes = freshPoll.options.map((_, optionIndex) =>
              Object.values(freshVoters).filter((value) => value === optionIndex).length
            );
            transaction.update(ref, { poll: { ...freshPoll, voters: freshVoters, votes: freshVotes } });
          });
          postElement.dataset.pollLoaded = "";
          box.remove();
          mountPoll(postElement);
        } catch (error) { voteButton.disabled = false; alert(`No se pudo registrar el voto: ${error.message}`); }
      };
      box.appendChild(voteButton);
    });
    const totalLabel = document.createElement("small");
    totalLabel.textContent = `${total} votos`;
    box.appendChild(totalLabel);
    postElement.appendChild(box);
  } catch (error) { postElement.dataset.pollLoaded = ""; console.warn("No se pudo cargar encuesta", error); }
}
window.renderPostPoll = (postElement, poll) => mountPoll(postElement, poll);
const postObserver = new MutationObserver((records) => records.forEach((record) => record.addedNodes.forEach((node) => {
  if (node.nodeType !== Node.ELEMENT_NODE) return;
  if (node.matches?.('.post[data-has-poll="true"]')) mountPoll(node);
  node.querySelectorAll?.('.post[data-has-poll="true"]').forEach(mountPoll);
})));
postObserver.observe($("postsContainer"), { childList: true, subtree: true });
postObserver.observe($("profileUserPosts"), { childList: true, subtree: true });

// Los reportes se guardan como registros privados; los bloqueos se asocian a la cuenta que los crea.
const moderationSearch = $("moderationUserSearch");
const moderationUid = $("moderationUid");
const moderationSuggestions = $("moderationSuggestions");
moderationSearch?.addEventListener("input", async () => {
  if (moderationUid) moderationUid.value = "";
  if (!moderationSuggestions) return;
  moderationSuggestions.replaceChildren();
  const term = moderationSearch.value.trim().toLocaleLowerCase();
  if (!term) return;
  try {
    const people = await getGroupUsers();
    const matches = people
      .filter((person) => person.uid !== activeUser?.uid && person.name.toLocaleLowerCase().includes(term))
      .sort((first, second) => Number(!first.name.toLocaleLowerCase().startsWith(term)) - Number(!second.name.toLocaleLowerCase().startsWith(term)))
      .slice(0, 8);
    if (!matches.length) return appendEmpty(moderationSuggestions, "No se encontraron personas.");
    matches.forEach((person) => {
      const option = document.createElement("button");
      option.type = "button";
      option.setAttribute("role", "option");
      option.textContent = person.name + (person.username ? ` · @${person.username}` : "");
      option.addEventListener("click", () => {
        moderationSearch.value = person.name;
        moderationUid.value = person.uid;
        moderationSuggestions.replaceChildren();
      });
      moderationSuggestions.appendChild(option);
    });
  } catch (error) { appendEmpty(moderationSuggestions, `No se pudieron buscar usuarios: ${error.message}`); }
});

async function renderBlockedUsers() {
  const list = $("blockedUsersList");
  if (!activeUser || !list) return;
  list.replaceChildren();
  try {
    const snap = await getDoc(doc(db, "users", activeUser.uid));
    const blocked = snap.exists() ? snap.data().blockedUsers || [] : [];
    if (!blocked.length) return appendEmpty(list, "No has bloqueado usuarios.");
    const people = await getGroupUsers();
    blocked.forEach((uid) => {
      const row = document.createElement("div");
      row.className = "campus-list-item";
      const label = document.createElement("span");
      label.textContent = people.find((person) => person.uid === uid)?.name || "Usuario";
      const unblock = document.createElement("button");
      unblock.textContent = "Desbloquear";
      unblock.onclick = async () => {
        const latest = await getDoc(doc(db, "users", activeUser.uid));
        await updateDoc(doc(db, "users", activeUser.uid), { blockedUsers: (latest.data()?.blockedUsers || []).filter((item) => item !== uid) });
        renderBlockedUsers();
        window.activateTab?.("home");
      };
      row.append(label, unblock);
      list.appendChild(row);
    });
  } catch (error) { appendEmpty(list, `No se pudo leer la lista: ${error.message}`); }
}
$("moderationForm")?.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!activeUser) return;
  const reportedUid = escapeText(moderationUid?.value);
  if (!reportedUid || reportedUid === activeUser.uid) return alert("Busca y selecciona a una persona de la lista.");
  try {
    await addDoc(collection(db, "userReports"), {
      reporterUid: activeUser.uid, reportedUid, reason: $("reportReason").value,
      status: "open", createdAt: serverTimestamp(),
    });
    $("moderationStatus").textContent = "Reporte enviado. Gracias por ayudar a cuidar la comunidad.";
  } catch (error) { alert(`No se pudo enviar el reporte: ${error.message}`); }
});
$("blockUserBtn")?.addEventListener("click", async () => {
  if (!activeUser) return;
  const blockedUid = escapeText(moderationUid?.value);
  if (!blockedUid || blockedUid === activeUser.uid) return alert("Busca y selecciona a una persona de la lista.");
  try {
    await runTransaction(db, async (transaction) => {
      const ref = doc(db, "users", activeUser.uid);
      const snap = await transaction.get(ref);
      const blocked = new Set(snap.exists() ? snap.data().blockedUsers || [] : []);
      blocked.add(blockedUid);
      transaction.update(ref, { blockedUsers: [...blocked] });
    });
    $("moderationStatus").textContent = "Usuario bloqueado en esta cuenta.";
    renderBlockedUsers();
    window.activateTab?.("home");
  } catch (error) { alert(`No se pudo bloquear al usuario: ${error.message}`); }
});

// El indicador de escritura escucha el identificador de conversación que proporciona el módulo principal del chat.
// Escucha el estado de escritura de la conversación activa y descarta indicadores vencidos.
function watchTyping(chatId) {
  clearTimeout(typingWriteTimer);
  clearTimeout(typingStopTimer);
  if (unsubscribeTyping) unsubscribeTyping();
  unsubscribeTyping = null;
  const previousChatId = typingChatId;
  if (previousChatId && previousChatId !== chatId && activeUser) {
    setDoc(doc(db, "chats", previousChatId, "typing", activeUser.uid), { typing: false, updatedAt: serverTimestamp() }, { merge: true }).catch(() => {});
  }
  typingChatId = chatId || "";
  const header = $("chatWithName");
  let indicator = $("typingIndicator");
  if (!indicator && header) {
    indicator = document.createElement("small");
    indicator.id = "typingIndicator";
    indicator.className = "typing-indicator";
    header.insertAdjacentElement("afterend", indicator);
  }
  if (indicator) indicator.textContent = "";
  if (!typingChatId || !activeUser) return;
  unsubscribeTyping = onSnapshot(collection(db, "chats", typingChatId, "typing"), (snapshot) => {
    const now = Date.now();
    const someoneTyping = snapshot.docs.some((item) => item.id !== activeUser.uid
      && item.data().typing === true
      && item.data().updatedAt?.toMillis?.() > now - 8000);
    if (indicator) indicator.textContent = someoneTyping ? "Escribiendo…" : "";
  });
}
const chatWindow = $("chatWindow");
if (chatWindow) new MutationObserver(() => watchTyping(chatWindow.dataset.chatId || ""))
  .observe(chatWindow, { attributes: true, attributeFilter: ["data-chat-id"] });
$("chatInput")?.addEventListener("input", () => {
  if (!activeUser || !typingChatId) return;
  clearTimeout(typingWriteTimer);
  clearTimeout(typingStopTimer);
  typingWriteTimer = setTimeout(() => {
    setDoc(doc(db, "chats", typingChatId, "typing", activeUser.uid), {
      typing: true, updatedAt: serverTimestamp(),
    }, { merge: true }).catch(() => {});
  }, 250);
  typingStopTimer = setTimeout(() => {
    setDoc(doc(db, "chats", typingChatId, "typing", activeUser.uid), {
      typing: false, updatedAt: serverTimestamp(),
    }, { merge: true }).catch(() => {});
  }, 1800);
});
window.addEventListener("beforeunload", () => {
  if (activeUser && typingChatId) setDoc(doc(db, "chats", typingChatId, "typing", activeUser.uid), { typing: false, updatedAt: serverTimestamp() }, { merge: true }).catch(() => {});
});
