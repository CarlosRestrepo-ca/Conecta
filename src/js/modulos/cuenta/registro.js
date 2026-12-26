// Formulario para crear una cuenta.
import { DEFAULT_INSTITUTIONAL_COVER } from "../../nucleo/imagenes.js";
import { elements } from "../../nucleo/elementos.js";
import { setCurrentUser } from "../../nucleo/estado.js";
import {
  auth,
  createUserWithEmailAndPassword,
  db,
  doc,
  serverTimestamp,
  setDoc,
} from "../../nucleo/supabase/index.js";
import { requestNotificationPermissionAndToken } from "../notificaciones/permiso.js";

const registerForm = document.getElementById("registerForm");
const regUser = document.getElementById("regUser");
const regPass = document.getElementById("regPass");
const regPassConfirm = document.getElementById("regPassConfirm");
const registerError = document.getElementById("registerError");

export function iniciarRegistro() {
  registerForm.onsubmit = async (e) => {
    e.preventDefault();
    registerError.textContent = "";
    const email = regUser.value.trim();
    const password = regPass.value;
    const confirm = regPassConfirm.value;
    if (!email || !password || !confirm) {
      registerError.textContent = "Completa todos los campos.";
      return;
    }
    if (!/^[^\s@]+@unicartagena\.edu\.co$/i.test(email)) {
      registerError.textContent = "Solo puedes registrarte con un correo @unicartagena.edu.co.";
      return;
    }
    if (password.length < 8 || !/\p{L}/u.test(password) || !/\d/.test(password)) {
      registerError.textContent =
        "La contraseña debe tener al menos 8 caracteres e incluir letras y números.";
      return;
    }
    if (password !== confirm) {
      registerError.textContent = "Las contraseñas no coinciden.";
      return;
    }
    try {
      const userCredential = await createUserWithEmailAndPassword(auth, email, password);
      const newUser = userCredential.user;
      setCurrentUser(newUser);
      const username = email.split("@")[0].toLowerCase();
      await setDoc(doc(db, "users", newUser.uid), {
        email,
        username,
        online: true,
        activeStatus: true,
        lastActive: serverTimestamp(),
        profile: {
          name: "",
          photo: "",
          cover: DEFAULT_INSTITUTIONAL_COVER,
          birthDate: "",
          civilStatus: "",
          birthPlace: "",
        },
        privacy: { birthDate: "public", civilStatus: "public", email: "private" },
        friends: [],
        friendRequests: [],
        friendRequestsSent: [],
      });
      regUser.value = "";
      regPass.value = "";
      regPassConfirm.value = "";
      elements.authSection.classList.add("hidden");

      // Request notification permission and token on signup

      await requestNotificationPermissionAndToken();
    } catch (err) {
      if (err.code === "auth/email-already-in-use") {
        registerError.textContent = "Este correo ya está registrado.";
      } else {
        registerError.textContent = err.message || "Error registrando usuario.";
      }
    }
  };
}
