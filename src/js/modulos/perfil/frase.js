// Frase personal del perfil.
import {
  auth,
  collection,
  db,
  doc,
  getDoc,
  getDocs,
  onAuthStateChanged,
  setDoc,
} from "../../nucleo/supabase/index.js";

const profileSection = document.getElementById("profileSection");
const profilePreview = document.getElementById("profilePreview");
const profileTagline = document.getElementById("profileTagline");
const profileTaglineDisplay = document.getElementById("profileTaglineDisplay");
const userInfoSection = document.getElementById("userInfoSection");
const userInfoName = document.getElementById("userInfoName");
const userInfoUsername = document.getElementById("userInfoUsername");
const userInfoEmail = document.getElementById("userInfoEmail");
const userInfoTagline = document.getElementById("userInfoTagline");
const profileTaglineCount = document.getElementById("profileTaglineCount");
const defaultProfileTagline = "Comparte una frase sobre ti";
let userInfoTaglineLoad = 0;
async function showPublicProfileTagline() {
  if (!userInfoSection || userInfoSection.classList.contains("hidden") || !userInfoTagline) return;
  const loadId = ++userInfoTaglineLoad;
  const username = userInfoUsername?.textContent.trim().toLowerCase();
  const email = userInfoEmail?.textContent.trim().toLowerCase();
  const name = userInfoName?.textContent.trim().toLowerCase();
  if (!username && !email && !name) return;

  try {
    const usersSnapshot = await getDocs(collection(db, "users"));
    if (loadId !== userInfoTaglineLoad) return;
    const matchingUser = usersSnapshot.docs.find((userDoc) => {
      const data = userDoc.data();
      const profile = data.profile || {};
      return (
        (username &&
          String(data.username || "")
            .trim()
            .toLowerCase() === username) ||
        (email &&
          String(data.email || "")
            .trim()
            .toLowerCase() === email) ||
        (name &&
          String(profile.name || data.name || "")
            .trim()
            .toLowerCase() === name)
      );
    });
    const data = matchingUser?.data() || {};
    const tagline = String(data.profileTagline || data.profile?.tagline || "")
      .trim()
      .slice(0, 123);
    userInfoTagline.textContent = tagline;
    userInfoTagline.hidden = !tagline;
    if (tagline && userInfoName?.textContent.trim().toLowerCase() === "perfil de usuario") {
      userInfoName.textContent = tagline;
      userInfoTagline.hidden = true;
    }
  } catch (error) {
    console.warn("No se pudo cargar la frase del perfil público:", error);
  }
}

const userInfoObserver = new MutationObserver(() => {
  if (!userInfoSection?.classList.contains("hidden")) setTimeout(showPublicProfileTagline, 0);
  else userInfoTaglineLoad++;
});
const defaultProfilePhoto = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 160"><rect width="160" height="160" rx="80" fill="#dceaff"/><circle cx="80" cy="59" r="29" fill="#7f9fc9"/><path d="M25 145c5-31 26-48 55-48s50 17 55 48" fill="#7f9fc9"/></svg>')}`;
let profileUser = null;
let profileLoadPending = false;
function actualizarContador() {
  if (profileTagline && profileTaglineCount)
    profileTaglineCount.textContent = `${profileTagline.value.length}/123`;
}

async function showSavedProfilePhoto() {
  if (!profileUser || !profilePreview || profileLoadPending) return;
  profileLoadPending = true;
  try {
    const userSnapshot = await getDoc(doc(db, "users", profileUser.uid));
    if (!userSnapshot.exists()) return;

    const userData = userSnapshot.data();
    const profileData = userData.profile || {};
    const tagline = String(userData.profileTagline || profileData.tagline || "").slice(0, 123);
    if (profileTagline) profileTagline.value = tagline;
    actualizarContador();
    if (profileTaglineDisplay) profileTaglineDisplay.textContent = tagline || defaultProfileTagline;
    const photoUrl =
      profileData.photoURL ||
      profileData.photoUrl ||
      profileData.photo ||
      profileData.avatar ||
      profileData.profilePic ||
      userData.photoURL ||
      userData.photoUrl ||
      userData.photo ||
      userData.avatar ||
      userData.profilePic;

    if (typeof photoUrl === "string" && photoUrl.trim()) {
      profilePreview.src = photoUrl;
      profilePreview.style.display = "block";
      profilePreview.alt = "Foto de perfil";
    } else {
      profilePreview.src = defaultProfilePhoto;
      profilePreview.style.display = "block";
      profilePreview.alt = "Avatar predeterminado";
    }
  } catch (error) {
    console.warn("No se pudo cargar la foto del perfil:", error);
  } finally {
    profileLoadPending = false;
  }
}

export function iniciarFrase() {
  if (userInfoSection)
    userInfoObserver.observe(userInfoSection, { attributes: true, attributeFilter: ["class"] });
  if (profilePreview) {
    profilePreview.src = defaultProfilePhoto;
    profilePreview.style.display = "block";
    profilePreview.alt = "Avatar predeterminado";
    profilePreview.onerror = () => {
      profilePreview.src = defaultProfilePhoto;
      profilePreview.alt = "Avatar predeterminado";
    };
  }
  profileTagline?.addEventListener("input", () => {
    actualizarContador();
    if (profileTaglineDisplay) {
      profileTaglineDisplay.textContent = profileTagline.value.slice(0, 123) || defaultProfileTagline;
    }
  });
  document.getElementById("profileForm")?.addEventListener("submit", async () => {
    if (!profileUser) return;
    const tagline = (profileTagline?.value || "").trim().slice(0, 123);
    try {
      await setDoc(doc(db, "users", profileUser.uid), { profileTagline: tagline }, { merge: true });
      if (profileTaglineDisplay) profileTaglineDisplay.textContent = tagline || defaultProfileTagline;
    } catch (error) {
      console.warn("No se pudo guardar la frase del perfil:", error);
    }
  });
  onAuthStateChanged(auth, (user) => {
    profileUser = user;
    if (user && !profileSection?.classList.contains("hidden")) showSavedProfilePhoto();
  });
  // Solo la transición de la propia ventana: las de los campos no deben recargar lo que se está escribiendo.
  profileSection?.addEventListener("transitionend", (event) => {
    if (event.target === profileSection) showSavedProfilePhoto();
  });
  document.getElementById("btnProfile")?.addEventListener("click", () => {
    setTimeout(showSavedProfilePhoto, 0);
  });
}
