// Formulario para editar el perfil propio.
import { DEFAULT_INSTITUTIONAL_COVER } from "../../nucleo/imagenes.js";
import { elements } from "../../nucleo/elementos.js";
import { getCurrentUser } from "../../nucleo/estado.js";
import { uploadFile } from "../../nucleo/archivos.js";
import { db, doc, getDoc, updateDoc } from "../../nucleo/supabase/index.js";

// Profile loading and saving
export async function loadProfile() {
  const sessionUser = getCurrentUser();
  if (!sessionUser) return;
  const userDoc = await getDoc(doc(db, "users", sessionUser.uid));
  if (!userDoc.exists()) return;

  const userData = userDoc.data();
  const profile = userData.profile || {};

  elements.profileName.value = profile.name || "";
  elements.birthDate.value = profile.birthDate || "";
  elements.civilStatus.value = profile.civilStatus || "";
  elements.birthPlace.value = profile.birthPlace || "";

  elements.profilePreview.src =
    profile.photo || "https://uploads.onecompiler.io/44amdv2fa/44amdvnzz/acceso.png";
  elements.profileCareer.value = profile.career || "";
  elements.profileSemester.value = profile.semester || "";
}

export function iniciarMiPerfil() {
  elements.profileForm.onsubmit = async (e) => {
    e.preventDefault();
    const sessionUser = getCurrentUser();
    if (!sessionUser) return alert("Debes iniciar sesión.");

    const name = elements.profileName.value.trim();
    const birthDate = elements.birthDate.value;
    const civilStatus = elements.civilStatus.value;
    const birthPlace = elements.birthPlace.value.trim();
    const career = elements.profileCareer.value.trim();
    const semester = elements.profileSemester.value;
    let photoUrl = "";

    try {
      if (elements.profilePic.files.length > 0) {
        const file = elements.profilePic.files[0];
        photoUrl = await uploadFile(file, "image");
      }
      const userRef = doc(db, "users", sessionUser.uid);
      const userDoc = await getDoc(userRef);
      const userData = userDoc.exists() ? userDoc.data() : {};

      const updatedProfile = {
        name,
        birthDate,
        civilStatus,
        birthPlace,
        career, // GUARDA carrera
        semester, // GUARDA semestre
        photo: photoUrl || userData.profile?.photo || "",
        cover: userData.profile?.cover || DEFAULT_INSTITUTIONAL_COVER,
      };

      await updateDoc(userRef, { profile: updatedProfile });

      alert("Perfil actualizado.");

      // Actualiza la vista previa en el formulario
      elements.profilePreview.src =
        updatedProfile.photo || "https://uploads.onecompiler.io/44amdv2fa/44amdvnzz/acceso.png";
      elements.profileName.value = updatedProfile.name || "";
      elements.birthDate.value = updatedProfile.birthDate || "";
      elements.civilStatus.value = updatedProfile.civilStatus || "";
      elements.birthPlace.value = updatedProfile.birthPlace || "";
      elements.profileCareer.value = updatedProfile.career || "";
      elements.profileSemester.value = updatedProfile.semester || "";
    } catch (e) {
      alert("Error guardando perfil: " + e.message);
    }
  };
}
