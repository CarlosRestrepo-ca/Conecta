// Arma una publicación completa a partir de sus partes.
import { elements } from "../../nucleo/elementos.js";
import { showUserInfo } from "../perfil/perfil-publico.js";
import { renderDisplayName } from "../perfil/insignias.js";
import { mountPoll } from "../encuestas/en-publicacion.js";
import { renderCommentsSystem } from "../comentarios/comentarios.js";
import {
  appendPostVideo,
  createPostDate,
  createPostImages,
  createPostMenu,
  createReactionButton,
} from "./partes.js";
import { createReactionsSummary } from "./reacciones.js";

export async function renderPost(postId, postData, target = elements.postsContainer, idPrefix = "") {
  const postDiv = document.createElement("div");
  postDiv._postData = postData;
  postDiv.className = "post";
  postDiv.dataset.postId = postId;
  postDiv.dataset.authorId = postData.authorId || "";
  postDiv.dataset.hasPoll = postData.poll ? "true" : "false";
  postDiv.style.position = "relative";
  postDiv.id = `${idPrefix}post_${postId}`;

  // Contenedor superior con nombre y menú
  const topContainer = document.createElement("div");
  topContainer.style.display = "flex";
  topContainer.style.justifyContent = "space-between";
  topContainer.style.alignItems = "center";
  topContainer.style.position = "relative";

  // Nombre clickeable
  const authorEl = document.createElement("div");
  authorEl.className = "post-author";
  authorEl.tabIndex = 0;
  authorEl.style.userSelect = "text";
  authorEl.style.outline = "none";
  authorEl.style.textDecoration = "none";
  authorEl.style.flexGrow = "1";
  authorEl.dataset.profileUserId = postData.authorId || "";
  authorEl.addEventListener("click", () => showUserInfo(postData.authorId));

  renderDisplayName(authorEl, postData.authorName);

  // Añadir nombre y menú a contenedor superior
  topContainer.appendChild(authorEl);
  topContainer.append(...createPostMenu(postId, postData));

  // Ensamblar post
  postDiv.appendChild(topContainer);
  postDiv.appendChild(createPostDate(postData));

  // Texto si existe y no vacío
  if (postData.text && postData.text.trim() !== "") {
    const textEl = document.createElement("div");
    textEl.className = "post-text";
    textEl.textContent = postData.text;
    postDiv.appendChild(textEl);
  }

  if (postData.video) appendPostVideo(postDiv, postId, postData);

  // Soporta publicaciones nuevas con varias fotos y las antiguas con un solo campo image.
  const imageUrls =
    Array.isArray(postData.images) && postData.images.length
      ? postData.images.filter((url) => typeof url === "string" && url)
      : postData.image
        ? [postData.image]
        : [];
  if (imageUrls.length) postDiv.appendChild(createPostImages(imageUrls));

  const reactionsArea = document.createElement("div");
  reactionsArea.className = "post-reactions-area";
  const reactionControl = document.createElement("div");
  reactionControl.className = "post-reaction-control";
  reactionControl.append(createReactionButton(postDiv, postId, postData));
  const reactionsSummary = createReactionsSummary(postId, postData);
  reactionsArea.append(reactionControl, reactionsSummary);

  // Comentarios: comments-system.js gestiona comentarios, menciones @ y respuestas.
  renderCommentsSystem(postDiv, postId, reactionsArea, { showUserInfo, renderDisplayName });

  target.appendChild(postDiv);
  if (postData.poll) mountPoll(postDiv, postData.poll);
}
