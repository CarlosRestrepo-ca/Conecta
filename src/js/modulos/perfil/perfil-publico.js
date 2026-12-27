// Perfil de otra persona con sus publicaciones.
import { DEFAULT_AVATAR } from "../../nucleo/imagenes.js";
import { fechaDeTexto } from "../../nucleo/fechas.js";
import { elements } from "../../nucleo/elementos.js";
import { appState, getCurrentUser } from "../../nucleo/estado.js";
import { collection, db, doc, getDoc, getDocs, query, where } from "../../nucleo/supabase/index.js";
import { renderPost } from "../publicaciones/publicacion.js";
import { stopFriendButtonListeners, updatePublicProfileActions } from "./boton-amistad.js";
import { renderDisplayName } from "./insignias.js";

const CIVIL_STATUS = { soltero: "Soltero/a", casado: "Casado/a", otro: "Otro" };
let postsGeneration = 0;

const emptyMessage = (text) => {
  const message = document.createElement("p");
  message.className = "pp-vacio";
  message.textContent = text;
  return message;
};

// Carga las publicaciones del usuario mostrado en su perfil.
async function loadProfilePosts(uid) {
  const container = elements.profileUserPosts;
  if (!container) return;

  const generation = ++postsGeneration;
  const counter = document.getElementById("profilePostsCount");
  counter.hidden = true;
  container.replaceChildren(emptyMessage("Cargando publicaciones…"));
  try {
    const postsSnapshot = await getDocs(query(collection(db, "posts"), where("authorId", "==", uid)));
    const posts = postsSnapshot.docs
      .map((postDoc) => ({ id: postDoc.id, data: postDoc.data() }))
      .sort((a, b) => {
        const aTime = a.data.timestamp?.toMillis?.() || 0;
        const bTime = b.data.timestamp?.toMillis?.() || 0;
        return bTime - aTime;
      });

    // Si ya se abrió otro perfil, este resultado no se muestra.
    if (generation !== postsGeneration) return;
    if (posts.length === 0) {
      container.replaceChildren(emptyMessage("Todavía no hay publicaciones."));
      return;
    }
    counter.textContent = String(posts.length);
    counter.hidden = false;
    container.replaceChildren();

    for (const post of posts) {
      await renderPost(post.id, post.data, container, "profile_");
    }
  } catch (error) {
    console.error("Error cargando publicaciones del perfil:", error);
    container.replaceChildren(emptyMessage("No se pudieron cargar las publicaciones."));
  }
}

// Show user info modal
export async function showUserInfo(uid) {
  const userDoc = await getDoc(doc(db, "users", uid));
  if (!userDoc.exists()) return alert("Usuario no encontrado.");
  const userData = userDoc.data();
  const p = userData.profile || {};
  elements.userInfoSection.dataset.userId = uid;
  if (elements.userInfoPic) {
    elements.userInfoPic.onerror = () => {
      elements.userInfoPic.onerror = null;
      elements.userInfoPic.src = DEFAULT_AVATAR;
    };

    elements.userInfoPic.src = p.photo || DEFAULT_AVATAR;
  }

  const nameToShow = p.name && p.name.trim() !== "" ? p.name : userData.username || "Desconocido";
  renderDisplayName(elements.userInfoName, nameToShow);

  // Respeta la privacidad elegida por cada usuario antes de mostrar sus datos.
  const profilePrivacy = userData.privacy || {};
  const canSee = (field) =>
    profilePrivacy[field] !== "private" &&
    (profilePrivacy[field] !== "friends" ||
      (appState.profile?.friends || []).includes(uid) ||
      uid === getCurrentUser()?.uid);
  const birthVisible = canSee("birthDate");
  const civilVisible = canSee("civilStatus");
  const emailVisible = canSee("email");
  // Render database values as text, never as HTML; profile fields may contain untrusted data.
  const profileFields = [
    [elements.userInfoUsername, userData.username, true],
    [elements.userInfoBirthDate, birthVisible ? fechaDeTexto(p.birthDate) : "", birthVisible],
    [
      elements.userInfoCivilStatus,
      civilVisible ? CIVIL_STATUS[p.civilStatus] || p.civilStatus : "",
      civilVisible,
    ],
    [elements.userInfoEmail, emailVisible ? userData.email : "", emailVisible],
    [elements.userInfoCareer, p.career, true],
    [elements.userInfoSemester, p.semester, true],
    [elements.userInfoBirthPlace, p.birthPlace, true],
  ];
  profileFields.forEach(([valueElement, value, allowed]) => {
    if (!valueElement) return;
    const safeValue = allowed ? String(value || "").trim() : "";
    valueElement.textContent = safeValue;
    const card = valueElement.closest(".pp-dato, .pp-usuario");
    if (card) card.hidden = !safeValue;
  });
  document.getElementById("userInfoDataTitle").hidden =
    !elements.userInfoSection.querySelector(".pp-dato:not([hidden])");
  elements.userInfoSection.classList.remove("hidden");
  elements.userInfoSection.scrollTop = 0;
  await updatePublicProfileActions(uid, userData);
  await loadProfilePosts(uid);
}

export function iniciarPerfilPublico() {
  // On desktop, route clicks on tagged names to the public profile, including names in dynamic content.
  document.addEventListener(
    "click",
    (event) => {
      if (!window.matchMedia("(min-width: 721px)").matches) return;
      const name = event.target.closest("[data-profile-user-id]");
      const uid = name?.dataset.profileUserId;
      if (!uid) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      showUserInfo(uid);
    },
    true,
  );
  const close = () => {
    stopFriendButtonListeners();
    elements.userInfoSection.classList.add("hidden");
  };
  elements.closeUserInfoBtn.onclick = close;
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || elements.userInfoSection.classList.contains("hidden")) return;
    // Un visor o una lista abiertos encima se cierran primero.
    if (document.querySelector("#imageLightbox:not(.hidden), #reactionsViewModal:not(.hidden)")) return;
    close();
  });
}
