// Perfil de otra persona con sus publicaciones.
import { DEFAULT_INSTITUTIONAL_COVER } from "../../nucleo/imagenes.js";
import { elements } from "../../nucleo/elementos.js";
import { appState, getCurrentUser } from "../../nucleo/estado.js";
import { collection, db, doc, getDoc, getDocs, query, where } from "../../nucleo/supabase/index.js";
import { renderPost } from "../publicaciones/publicacion.js";
import { stopFriendButtonListeners, updatePublicProfileActions } from "./boton-amistad.js";
import { renderDisplayName } from "./insignias.js";

// Carga las publicaciones del usuario mostrado en su perfil.
async function loadProfilePosts(uid) {
  const container = elements.profileUserPosts;
  if (!container) return;

  container.innerHTML = "";
  try {
    const postsSnapshot = await getDocs(query(collection(db, "posts"), where("authorId", "==", uid)));
    const posts = postsSnapshot.docs
      .map((postDoc) => ({ id: postDoc.id, data: postDoc.data() }))
      .sort((a, b) => {
        const aTime = a.data.timestamp?.toMillis?.() || 0;
        const bTime = b.data.timestamp?.toMillis?.() || 0;
        return bTime - aTime;
      });

    if (posts.length === 0) {
      container.innerHTML = '<p style="opacity:.85;">Esta persona todavía no ha realizado publicaciones.</p>';
      return;
    }

    for (const post of posts) {
      await renderPost(post.id, post.data, container, "profile_");
    }
  } catch (error) {
    console.error("Error cargando publicaciones del perfil:", error);
    container.innerHTML = '<p style="opacity:.85;">No se pudieron cargar las publicaciones.</p>';
  }
}

// Show user info modal
export async function showUserInfo(uid) {
  const userDoc = await getDoc(doc(db, "users", uid));
  if (!userDoc.exists()) return alert("Usuario no encontrado.");
  const userData = userDoc.data();
  const p = userData.profile || {};
  elements.userInfoSection.dataset.userId = uid;
  const defaultProfilePhoto = "https://uploads.onecompiler.io/44amdv2fa/44amdvnzz/acceso.png";
  if (elements.userInfoPic) {
    elements.userInfoPic.onerror = () => {
      elements.userInfoPic.onerror = null;
      elements.userInfoPic.src = defaultProfilePhoto;
    };

    elements.userInfoPic.src = p.photo || defaultProfilePhoto;
  }

  if (elements.userInfoCover) {
    elements.userInfoCover.onerror = () => {
      elements.userInfoCover.onerror = null;
      elements.userInfoCover.src = DEFAULT_INSTITUTIONAL_COVER;
    };

    elements.userInfoCover.src = p.cover || DEFAULT_INSTITUTIONAL_COVER;
  }
  const nameToShow = p.name && p.name.trim() !== "" ? p.name : userData.username || "Desconocido";
  renderDisplayName(elements.userInfoName, nameToShow);
  elements.userInfoUsername.textContent = userData.username || "Desconocido";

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
    [elements.userInfoBirthDate, birthVisible ? p.birthDate : "", birthVisible],
    [elements.userInfoCivilStatus, civilVisible ? p.civilStatus : "", civilVisible],
    [elements.userInfoEmail, emailVisible ? userData.email : "", emailVisible],
    [elements.userInfoCareer, p.career, true],
    [elements.userInfoSemester, p.semester, true],
    [elements.userInfoBirthPlace, p.birthPlace, true],
  ];
  profileFields.forEach(([valueElement, value, allowed]) => {
    if (!valueElement) return;
    const safeValue = allowed ? String(value || "").trim() : "";
    valueElement.textContent = safeValue;
    const card = valueElement.closest(".profile-info-card");
    if (card) card.hidden = !safeValue;
  });
  elements.userInfoSection.classList.remove("hidden");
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
  elements.closeUserInfoBtn.onclick = () => {
    stopFriendButtonListeners();
    elements.userInfoSection.classList.add("hidden");
  };
}
