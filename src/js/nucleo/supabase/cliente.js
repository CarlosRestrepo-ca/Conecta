// Crea la conexión con Supabase usando los datos de config.js.
import config from "../../../config.js";
import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.121.0/+esm";

export const supabase = createClient(config.supabaseUrl, config.supabaseKey, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: "conecta-auth" },
  global: {
    // keepalive permite guardar "desconectado" cuando se cierra la pestaña.
    fetch: (input, init = {}) => fetch(input, document.visibilityState === "hidden" && init.method === "POST"
      && String(init.body || "").length < 60000 ? { ...init, keepalive: true } : init),
  },
});
