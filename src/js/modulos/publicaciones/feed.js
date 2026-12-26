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
        // Bound the live feed so a large history cannot flood the client on every session.
        query(collection(db, "posts"), orderBy("timestamp", "desc"), limit(postsPageLimit)),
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

function updatePost(existingPost, postData) {
  if (!existingPost) return;

  const previousData = existingPost._postData;
  if (previousData) {
    const unchangedExceptViews = [...new Set([...Object.keys(previousData), ...Object.keys(postData)])]
      .filter((key) => key !== "videoViews")
      .every((key) => JSON.stringify(previousData[key]) === JSON.stringify(postData[key]));
    if (unchangedExceptViews) {
      existingPost._postData = postData;
      const counter = existingPost.querySelector(".post-video-views");
      if (counter) {
        const views = Math.max(0, Number(postData.videoViews) || 0);
        counter.dataset.count = String(views);
        counter.textContent = `👁 ${views} vistas`;
        counter.setAttribute("aria-label", `Visualizaciones: ${views}`);
      }
      return;
    }
  }

  const postId = existingPost.id.replace(/^post_/, "");
  existingPost.remove();
  renderPost(postId, postData);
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
  postsMoreButton.style.cssText = "display:block;margin:12px auto;padding:8px 16px;";
  postsMoreButton.hidden = true;
  postsMoreButton.addEventListener("click", () => {
    postsPageLimit += POSTS_PAGE_SIZE;
    startPostsListener();
  });
  elements.postsContainer?.after(postsMoreButton);
}
