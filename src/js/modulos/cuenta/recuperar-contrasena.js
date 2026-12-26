// Solicita el correo para restablecer la contraseña.
import { auth, sendPasswordResetEmail } from "../../nucleo/supabase/index.js";

const forgotPasswordBtn = document.getElementById("forgotPasswordBtn");

export function iniciarRecuperarContrasena() {
  forgotPasswordBtn.addEventListener("click", () => {
    const email = prompt("Por favor, ingresa tu correo electrónico para restablecer la contraseña:");
    if (email && email.trim() !== "") {
      sendPasswordResetEmail(auth, email.trim())
        .then(() => {
          alert("Se ha enviado un correo para restablecer tu contraseña.");
        })
        .catch((error) => {
          alert("Error: " + (error.message || "No se pudo enviar el correo."));
        });
    }
  });
}
