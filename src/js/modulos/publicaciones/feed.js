// Lista de publicaciones en tiempo real con paginación.
import { elements } from "../../nucleo/elementos.js";
import { appState, getCurrentUser, trackListener } from "../../nucleo/estado.js";
import {
  collection,
  db,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  refreshEvery,
} from "../../nucleo/supabase/index.js";
import { renderPost } from "./publicacion.js";

let unsubscribePosts = null;
let postsListenerGeneration = 0;
// Paginación del feed: se amplía el límite del listener al pulsar "Cargar más".
const POSTS_PAGE_SIZE = 20;
let postsPageLimit = 50;
// Botón de paginación del feed, colocado justo después de las publicaciones.
const postsMoreButton = document.createElement("button");
// Listener de posts filtrando según privacidad y usuario
export async function startPostsListener() {
  const generation = ++postsListenerGeneration;
  if (unsubscribePosts) {
    unsubscribePosts();
    unsubscribePosts = null;
  }
  elements.postsContainer.innerHTML = '<p class="view-loading" role="status">Cargando publicaciones…</p>';
  const sessionUser = getCurrentUser();
  if (!sessionUser) return;
  const listeningUid = sessionUser.uid;

  try {
    const userDoc = await getDoc(doc(db, "users", listeningUid));
    if (generation !== postsListenerGeneration || !getCurrentUser() || getCurrentUser().uid !== listeningUid)
      return;

    const currentUserData = userDoc.exists() ? userDoc.data() : {};
    appState.profile = currentUserData;
    const friendsList = currentUserData.friends || [];
    const blockedUsers = currentUserData.blockedUsers || [];

    unsubscribePosts = trackListener(
      "feed",
      onSnapshot(
        // Lo nuevo llega al instante; las reacciones y vistas de los demás, cada minuto.
        query(
          collection(db, "posts"),
          orderBy("timestamp", "desc"),
          limit(postsPageLimit),
          refreshEvery(60000),
        ),
        (snapshot) => {
          elements.postsContainer.querySelector(":scope > .view-loading")?.remove();
          postsMoreButton.hidden = snapshot.size < postsPageLimit;
          snapshot.docChanges().forEach((change) => {
            const postId = change.doc.id;
            const postData = change.doc.data();

            let showPost;
            switch (postData.privacy) {
              case "public":
                showPost = true;
                break;
              case "friends":
                showPost =
                  friendsList.includes(postData.authorId) || postData.authorId === getCurrentUser()?.uid;
                break;
              case "private":
                showPost = postData.authorId === getCurrentUser()?.uid;
                break;
              default:
                showPost = true;
            }
            if (blockedUsers.includes(postData.authorId)) showPost = false;

            const existingPost = document.getElementById(`post_${postId}`);
            if (showPost) {
              if (change.type === "added" || change.type === "modified") {
                if (existingPost) {
                  updatePost(existingPost, postData);
                } else {
                  renderPost(postId, postData);
                  placeByDate(document.getElementById(`post_${postId}`));
                }
              }
            } else {
              if (existingPost) existingPost.remove();
            }
            if (change.type === "removed") {
              if (existingPost) existingPost.remove();
            }
          });
        },
      ),
    );
  } catch (error) {
    console.error("Error al cargar publicaciones:", error);
  }
}

// Las publicaciones nuevas entran en su lugar (arriba) y no al final de la lista.
export function placeByDate(post) {
  const time = (item) => item._postData?.timestamp?.toMillis?.() || 0;
  const older = [...elements.postsContainer.querySelectorAll(":scope > .post")].find(
    (item) => item !== post && time(item) < time(post),
  );
  if (older) older.before(post);
}

function updatePost(existingPost, postData) {
  if (!existingPost) return;

  const previousData = existingPost._postData;
  if (previousData) {
    // Vistas y reacciones se actualizan en su sitio: así no se pierde un comentario a medio escribir.
    const sameContent = [...new Set([...Object.keys(previousData), ...Object.keys(postData)])]
      .filter((key) => key !== "videoViews" && key !== "reactions")
      .every((key) => JSON.stringify(previousData[key]) === JSON.stringify(postData[key]));
    if (sameContent) {
      existingPost._postData = postData;
      existingPost.refreshReactions?.();
      const counter = existingPost.querySelector(".post-video-views");
      if (counter) {
        const views = Math.max(0, Number(postData.videoViews) || 0);
        counter.dataset.count = String(views);
        counter.textContent = `${views} vistas`;
        counter.setAttribute("aria-label", `Visualizaciones: ${views}`);
      }
      return;
    }
  }

  // Mientras el autor edita el texto no se redibuja, para no borrar lo que está escribiendo.
  if (existingPost.classList.contains("is-editing")) {
    existingPost._postData = postData;
    return;
  }

  const postId = existingPost.id.replace(/^post_/, "");
  const next = existingPost.nextElementSibling;
  existingPost.remove();
  renderPost(postId, postData);
  if (next?.isConnected) next.before(document.getElementById(`post_${postId}`));
}

export function stopPostsListener() {
  postsListenerGeneration++;
  postsMoreButton.hidden = true;
  if (unsubscribePosts) {
    unsubscribePosts();
    unsubscribePosts = null;
  }
  elements.postsContainer.innerHTML = "";
}

export function iniciarFeed() {
  postsMoreButton.type = "button";
  postsMoreButton.className = "load-more-button";
  postsMoreButton.textContent = "Cargar más publicaciones";
  postsMoreButton.hidden = true;
  postsMoreButton.addEventListener("click", () => {
    postsPageLimit += POSTS_PAGE_SIZE;
    startPostsListener();
  });
  elements.postsContainer?.after(postsMoreButton);
}
