// Arma una publicación completa a partir de sus partes.
import { crearAvatar } from "../../nucleo/avatar.js";
import { elements } from "../../nucleo/elementos.js";
import { showUserInfo } from "../perfil/perfil-publico.js";
import { renderDisplayName } from "../perfil/insignias.js";
import { mountPoll } from "../encuestas/en-publicacion.js";
import { renderCommentsSystem } from "../comentarios/comentarios.js";
import { appendPostVideo, createPostDate, createPostImages, createPostText, sharePost } from "./partes.js";
import { createPostMenu } from "./opciones.js";
import { createReactionBar } from "./reacciones.js";

export async function renderPost(postId, postData, target = elements.postsContainer, idPrefix = "") {
  const postDiv = document.createElement("div");
  postDiv._postData = postData;
  postDiv.className = "post pb";
  postDiv.dataset.postId = postId;
  postDiv.dataset.authorId = postData.authorId || "";
  postDiv.dataset.hasPoll = postData.poll ? "true" : "false";
  postDiv.id = `${idPrefix}post_${postId}`;

  // Encabezado: foto, nombre, fecha con privacidad y menú.
  const header = document.createElement("div");
  header.className = "pb-cabecera";
  const avatar = crearAvatar(postData.authorId, postData.authorName);
  avatar.dataset.profileUserId = postData.authorId || "";
  avatar.addEventListener("click", () => showUserInfo(postData.authorId));
  const heading = document.createElement("div");
  heading.className = "pb-autor";
  const authorEl = document.createElement("div");
  authorEl.className = "post-author";
  authorEl.tabIndex = 0;
  authorEl.setAttribute("role", "button");
  authorEl.dataset.profileUserId = postData.authorId || "";
  authorEl.addEventListener("click", () => showUserInfo(postData.authorId));
  authorEl.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && event.target === authorEl) showUserInfo(postData.authorId);
  });
  renderDisplayName(authorEl, postData.authorName);
  heading.append(authorEl, createPostDate(postData));
  header.append(avatar, heading, createPostMenu(postId, postData));
  postDiv.append(header);

  // En las encuestas la pregunta ya aparece en el recuadro de votación.
  const textBox = document.createElement("div");
  textBox.className = "pb-texto";
  postDiv.showText = () => {
    const { text, poll } = postDiv._postData;
    textBox.replaceChildren();
    if (text?.trim() && text.trim() !== poll?.question?.trim()) textBox.append(createPostText(text));
    heading.querySelector(".post-date")?.replaceWith(createPostDate(postDiv._postData));
  };
  postDiv.append(textBox);
  postDiv.showText();
  if (postData.video) appendPostVideo(postDiv, postId, postData);

  // Soporta publicaciones nuevas con varias fotos y las antiguas con un solo campo image.
  const imageUrls =
    Array.isArray(postData.images) && postData.images.length
      ? postData.images.filter((url) => typeof url === "string" && url)
      : postData.image
        ? [postData.image]
        : [];
  if (imageUrls.length) postDiv.append(createPostImages(imageUrls));

  const reactionBar = createReactionBar(postDiv, postId, {
    onComment: () => comments.focus(),
    onShowComments: () => comments.toggle(),
    onShare: () => sharePost(postId, postDiv._postData),
  });

  // Comentarios, menciones @ y respuestas.
  const comments = renderCommentsSystem(postDiv, postId, reactionBar, {
    showUserInfo,
    renderDisplayName,
    onCount: (count) => postDiv.showCommentCount(count),
  });

  target.appendChild(postDiv);
  if (postData.poll) mountPoll(postDiv, postData.poll);
}
