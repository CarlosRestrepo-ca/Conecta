// Formulario de inicio de sesión y cuenta atrás tras varios intentos.
import { auth, getLoginWait, signInWithEmailAndPassword } from "../../nucleo/supabase/index.js";

// Auth forms
const loginForm = document.getElementById("loginForm");
const loginUser = document.getElementById("loginUser");
const loginPass = document.getElementById("loginPass");
const loginError = document.getElementById("loginError");
const loginSubmit = loginForm.querySelector('button[type="submit"]');
let loginLockTimer = 0;
let loginBusy = false;
// Bloquea el formulario y muestra la cuenta atrás tras 5 intentos fallidos.
function startLoginLock(seconds) {
  clearInterval(loginLockTimer);
  const until = Date.now() + seconds * 1000;
  const label = (loginSubmit.dataset.label ||= loginSubmit.textContent);
  const tick = () => {
    const left = Math.ceil((until - Date.now()) / 1000);
    if (left <= 0) {
      clearInterval(loginLockTimer);
      loginSubmit.disabled = false;
      loginSubmit.textContent = label;
      loginError.textContent = "Ya puedes volver a intentarlo.";
      return;
    }
    loginSubmit.disabled = true;
    loginSubmit.textContent = `Espera ${left} s`;
  };
  loginError.textContent = "Demasiados intentos fallidos. Espera 30 segundos para volver a intentarlo.";
  tick();
  loginLockTimer = setInterval(tick, 250);
}

export function iniciarAcceso() {
  if (getLoginWait() > 0) startLoginLock(getLoginWait());
  loginForm.onsubmit = async (e) => {
    e.preventDefault();
    if (loginBusy || loginSubmit.disabled) return;
    loginError.textContent = "";
    const email = loginUser.value.trim();
    const password = loginPass.value;
    if (!email || !password) {
      loginError.textContent = "Completa todos los campos.";
      return;
    }
    loginBusy = true;
    try {
      await signInWithEmailAndPassword(auth, email, password);
      loginUser.value = "";
      loginPass.value = "";
    } catch (err) {
      loginPass.value = "";
      if (err.wait > 0) startLoginLock(err.wait);
      else if (err.code === "auth/wrong-password") {
        loginError.textContent = `Correo o contraseña incorrectos. ${err.remaining === 1 ? "Te queda 1 intento." : `Te quedan ${err.remaining} intentos.`}`;
      } else loginError.textContent = err.message || "Error iniciando sesión.";
    } finally {
      loginBusy = false;
    }
  };
}
