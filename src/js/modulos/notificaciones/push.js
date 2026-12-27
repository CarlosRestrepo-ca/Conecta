// Registra este dispositivo para recibir avisos aunque CONECTA esté cerrada.
import { supabase } from "../../nucleo/supabase/index.js";

const OFF_KEY = "conecta-avisos-desactivados";
export const pushSupported = () =>
  "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
export const pushTurnedOff = () => {
  try {
    return localStorage.getItem(OFF_KEY) === "1";
  } catch {
    return false;
  }
};
function rememberOff(off) {
  try {
    if (off) localStorage.setItem(OFF_KEY, "1");
    else localStorage.removeItem(OFF_KEY);
  } catch {}
}

const toBytes = (text) =>
  Uint8Array.from(atob(text.replaceAll("-", "+").replaceAll("_", "/")), (char) => char.charCodeAt(0));
const toText = (buffer) =>
  btoa(String.fromCharCode(...new Uint8Array(buffer)))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");

async function getRegistration() {
  const timeout = new Promise((_, reject) =>
    setTimeout(() => reject(new Error("La aplicación aún no está lista. Recarga la página.")), 10000),
  );
  return Promise.race([navigator.serviceWorker.ready, timeout]);
}

export async function getSubscription() {
  if (!pushSupported()) return null;
  const registration = await navigator.serviceWorker.getRegistration();
  return (await registration?.pushManager.getSubscription()) || null;
}

export async function enablePush() {
  if (!pushSupported()) throw new Error("Este navegador no admite avisos con la aplicación cerrada.");
  const { data: publicKey, error } = await supabase.rpc("push_public_key");
  if (error || !publicKey) throw new Error("Los avisos no están disponibles en este momento.");
  const registration = await getRegistration();
  let subscription = await registration.pushManager.getSubscription();
  const current = subscription?.options?.applicationServerKey;
  if (current && toText(current) !== publicKey) {
    await subscription.unsubscribe();
    subscription = null;
  }
  subscription ||= await registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: toBytes(publicKey),
  });
  const saved = await supabase.rpc("push_save", {
    p_endpoint: subscription.endpoint,
    p_p256dh: toText(subscription.getKey("p256dh")),
    p_auth: toText(subscription.getKey("auth")),
  });
  if (saved.error) throw new Error("No se pudo registrar este dispositivo.");
  rememberOff(false);
}

// Deja de avisar en este dispositivo. Con "remember" no se vuelve a activar solo al entrar.
export async function disablePush({ remember = false } = {}) {
  if (remember) rememberOff(true);
  const subscription = await getSubscription();
  if (!subscription) return;
  await supabase.rpc("push_remove", { p_endpoint: subscription.endpoint });
  await subscription.unsubscribe();
}
