// Mantiene la sesión actual y avisa cuando alguien entra o sale.
import { askNewPassword } from "./nueva-contrasena.js";
import { safeCall, stopRealtime } from "./tiempo-real.js";
import { clearUserData } from "./cache-usuarios.js";
import { supabase } from "./cliente.js";

/* ---------- Cuentas ---------- */
export const auth = { currentUser: null };
const authCallbacks = new Set();
let resolveAuth;
let authResolved = false;
export const authReady = new Promise((resolve) => { resolveAuth = resolve; });
function toUser(user) {
  if (!user) return null;
  const meta = user.user_metadata || {};
  return {
    uid: user.app_metadata?.legacy_uid || user.id,
    email: user.email || "",
    displayName: meta.name || null,
    photoURL: meta.avatar_url || null,
    emailVerified: Boolean(user.email_confirmed_at),
    getIdToken: async () => (await supabase.auth.getSession()).data.session?.access_token || "",
  };
}

export function applySession(session) {
  const next = toUser(session?.user);
  const changed = (auth.currentUser?.uid || null) !== (next?.uid || null);
  if (changed) {
    if (auth.currentUser) stopRealtime();
    clearUserData();
    auth.currentUser = next;
  }
  const first = !authResolved;
  authResolved = true;
  resolveAuth();
  if (first || changed) [...authCallbacks].forEach((entry) => notifyAuth(entry));
}

function notifyAuth(entry) {
  const user = auth.currentUser;
  if (entry.started && entry.last === (user?.uid || null)) return;
  entry.started = true;
  entry.last = user?.uid || null;
  safeCall(entry.fn, user);
}

export const isAdmin = async () => (await supabase.rpc("is_admin")).data === true;
export function onAuthStateChanged(_auth, fn) {
  const entry = { fn, started: false, last: null };
  authCallbacks.add(entry);
  if (authResolved) setTimeout(() => { if (authCallbacks.has(entry)) notifyAuth(entry); }, 0);
  return () => authCallbacks.delete(entry);
}


export function iniciarSesionSupabase() {
supabase.auth.onAuthStateChange((event, session) => {
  // Fuera del callback: dentro no se deben hacer otras llamadas a Supabase.
  setTimeout(() => {
    applySession(session);
    if (event === "PASSWORD_RECOVERY") askNewPassword();
  }, 0);
});
}
