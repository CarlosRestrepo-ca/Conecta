// Formulario para editar el perfil propio.
import { DEFAULT_AVATAR } from "../../nucleo/imagenes.js";
import { elements } from "../../nucleo/elementos.js";
import { getCurrentUser } from "../../nucleo/estado.js";
import { uploadFile } from "../../nucleo/archivos.js";
import { db, doc, getDoc, updateDoc } from "../../nucleo/supabase/index.js";

const nombreVisible = document.getElementById("profileNameDisplay");
const estadoFoto = document.getElementById("profilePicStatus");
let fotoTemporal = "";

function mostrarNombre() {
  if (nombreVisible) nombreVisible.textContent = elements.profileName.value.trim();
}

// Olvida la foto elegida que aún no se ha guardado.
function limpiarFotoElegida() {
  elements.profilePic.value = "";
  if (estadoFoto) estadoFoto.hidden = true;
  if (fotoTemporal) URL.revokeObjectURL(fotoTemporal);
  fotoTemporal = "";
}

// Profile loading and saving
export async function loadProfile() {
  const sessionUser = getCurrentUser();
  if (!sessionUser) return;
  const userDoc = await getDoc(doc(db, "users", sessionUser.uid));
  if (!userDoc.exists()) return;

  const userData = userDoc.data();
  const profile = userData.profile || {};

  limpiarFotoElegida();
  elements.profileName.value = profile.name || "";
  mostrarNombre();
  elements.birthDate.value = profile.birthDate || "";
  elements.civilStatus.value = profile.civilStatus || "";
  elements.birthPlace.value = profile.birthPlace || "";

  elements.profilePreview.src = profile.photo || DEFAULT_AVATAR;
  elements.profileCareer.value = profile.career || "";
  elements.profileSemester.value = profile.semester || "";
}

export function iniciarMiPerfil() {
  elements.profileName.addEventListener("input", mostrarNombre);

  // Muestra la foto elegida antes de guardarla.
  elements.profilePic.addEventListener("change", () => {
    const file = elements.profilePic.files[0];
    if (!file) return;
    if (fotoTemporal) URL.revokeObjectURL(fotoTemporal);
    fotoTemporal = URL.createObjectURL(file);
    elements.profilePreview.src = fotoTemporal;
    if (estadoFoto) estadoFoto.hidden = false;
  });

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
    const botonGuardar = elements.profileForm.querySelector('button[type="submit"]');

    try {
      botonGuardar.disabled = true;
      botonGuardar.textContent = "Guardando…";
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
        cover: userData.profile?.cover || "",
      };

      await updateDoc(userRef, { profile: updatedProfile });
      limpiarFotoElegida();

      alert("Perfil actualizado.");

      // Actualiza la vista previa en el formulario
      elements.profilePreview.src = updatedProfile.photo || DEFAULT_AVATAR;
      elements.profileName.value = updatedProfile.name || "";
      elements.birthDate.value = updatedProfile.birthDate || "";
      elements.civilStatus.value = updatedProfile.civilStatus || "";
      elements.birthPlace.value = updatedProfile.birthPlace || "";
      elements.profileCareer.value = updatedProfile.career || "";
      elements.profileSemester.value = updatedProfile.semester || "";
    } catch (e) {
      alert("Error guardando perfil: " + e.message);
    } finally {
      botonGuardar.disabled = false;
      botonGuardar.textContent = "Guardar perfil";
    }
  };
}
