// Registro, inicio y cierre de sesión, y recuperación de contraseña.
import { getLoginWait, lockedError, LOGIN_WAIT_SECONDS, MAX_LOGIN_ATTEMPTS, readLoginGuard, saveLoginGuard } from "./limite-acceso.js";
import { applySession, auth } from "./sesion.js";
import { DataError, toDataError } from "./errores.js";
import { supabase } from "./cliente.js";

const AUTH_MESSAGES = {
  invalid_credentials: ["auth/wrong-password", "Correo o contraseña incorrectos."],
  user_already_exists: ["auth/email-already-in-use", "Este correo ya está registrado."],
  email_exists: ["auth/email-already-in-use", "Este correo ya está registrado."],
  email_not_confirmed: ["auth/email-not-verified", "Confirma tu correo antes de entrar: abre el enlace que te enviamos."],
  weak_password: ["auth/weak-password", "La contraseña es demasiado débil. Usa al menos 8 caracteres, con letras y números."],
  same_password: ["auth/same-password", "La nueva contraseña debe ser distinta de la anterior."],
  email_address_invalid: ["auth/invalid-email", "El correo no es válido."],
  email_address_not_authorized: ["auth/email-not-authorized", "El servicio de correo de CONECTA aún no puede enviar mensajes a esta dirección."],
  over_email_send_rate_limit: ["auth/too-many-requests", "Se enviaron demasiados correos. Espera un momento e inténtalo de nuevo."],
  over_request_rate_limit: ["auth/too-many-requests", "Demasiados intentos. Espera un momento e inténtalo de nuevo."],
  signup_disabled: ["auth/operation-not-allowed", "El registro está desactivado en este momento."],
};
export function toAuthError(error) {
  if (/Database error saving new user/i.test(error?.message || "")) return new DataError("auth/invalid-email", "Solo puedes registrarte con un correo @unicartagena.edu.co.");
  const known = AUTH_MESSAGES[error?.code];
  if (known) return new DataError(known[0], known[1]);
  if (/fetch|network/i.test(error?.message || "")) return new DataError("auth/network-request-failed", "No hay conexión. Inténtalo de nuevo.");
  return new DataError(`auth/${error?.code || "unknown"}`, error?.message || "No se pudo completar la operación.");
}

const appUrl = () => window.location.origin + window.location.pathname;
export async function signInWithEmailAndPassword(_auth, email, password) {
  if (getLoginWait() > 0) throw lockedError(getLoginWait());
  const gate = await supabase.rpc("login_gate", { p_email: email });
  if (gate.error) throw toDataError(gate.error);
  if (!gate.data.allowed) throw lockedError(gate.data.wait);
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    const failure = toAuthError(error);
    if (failure.code !== "auth/wrong-password") throw failure;
    const fails = readLoginGuard().fails + 1;
    const remaining = Math.min(gate.data.remaining, MAX_LOGIN_ATTEMPTS - fails);
    if (remaining <= 0) throw lockedError(LOGIN_WAIT_SECONDS);
    saveLoginGuard({ fails, until: 0 });
    failure.remaining = remaining;
    throw failure;
  }
  saveLoginGuard({ fails: 0, until: 0 });
  supabase.rpc("login_ok").then(() => {}, () => {});
  applySession(data.session);
  return { user: auth.currentUser };
}

export async function createUserWithEmailAndPassword(_auth, email, password) {
  const { data, error } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: appUrl() } });
  if (error) throw toAuthError(error);
  if (data.user && data.user.identities?.length === 0) throw toAuthError({ code: "user_already_exists" });
  if (!data.session) throw new DataError("auth/confirm-email", "¡Cuenta creada! Te enviamos un correo: ábrelo para confirmar tu cuenta y luego inicia sesión.");
  applySession(data.session);
  return { user: auth.currentUser };
}

export async function signOut() {
  const { error } = await supabase.auth.signOut({ scope: "local" });
  if (error) throw toAuthError(error);
  applySession(null);
}

export async function sendPasswordResetEmail(_auth, email) {
  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: appUrl() });
  if (error) throw toAuthError(error);
}

