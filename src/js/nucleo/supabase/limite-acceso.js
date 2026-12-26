// Límite de acceso: 5 intentos fallidos y 30 segundos de espera.
import { DataError } from "./errores.js";

// Límite de acceso: 5 intentos y 30 segundos de espera. La base de datos lo aplica por cuenta
// (aunque se cambie de navegador) y este dispositivo lo aplica aunque se pruebe con correos distintos.
export const MAX_LOGIN_ATTEMPTS = 5;
export const LOGIN_WAIT_SECONDS = 30;
const LOGIN_GUARD_KEY = "conecta-login-guard";
export function readLoginGuard() {
  try {
    const saved = JSON.parse(localStorage.getItem(LOGIN_GUARD_KEY)) || {};
    const until = Math.min(Number(saved.until) || 0, Date.now() + LOGIN_WAIT_SECONDS * 1000);
    return { fails: Number(saved.fails) || 0, until };
  } catch { return { fails: 0, until: 0 }; }
}

export function saveLoginGuard(guard) {
  try { localStorage.setItem(LOGIN_GUARD_KEY, JSON.stringify(guard)); } catch { /* almacenamiento bloqueado */ }
}

export const getLoginWait = () => Math.max(0, Math.ceil((readLoginGuard().until - Date.now()) / 1000));
export function lockedError(seconds) {
  saveLoginGuard({ fails: 0, until: Date.now() + seconds * 1000 });
  const error = new DataError("auth/too-many-requests", `Demasiados intentos fallidos. Espera ${seconds} segundos.`);
  error.wait = seconds;
  return error;
}

