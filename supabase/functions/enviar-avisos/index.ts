// Envía los avisos push. Solo la llama la base de datos, que se identifica con un secreto interno.
import webpush from "npm:web-push@3.6.7";

const env = (name: string) => Deno.env.get(name) || "";
const base = env("SUPABASE_URL");
const key = env("SUPABASE_SERVICE_ROLE_KEY") || JSON.parse(env("SUPABASE_SECRET_KEYS") || "{}").default || "";

async function rpc(name: string, args: unknown) {
  const headers: Record<string, string> = { "Content-Type": "application/json", apikey: key };
  if (!key.startsWith("sb_")) headers.Authorization = `Bearer ${key}`;
  const response = await fetch(`${base}/rest/v1/rpc/${name}`, { method: "POST", headers, body: JSON.stringify(args) });
  if (!response.ok) throw new Error(`${name}: ${response.status}`);
  const text = await response.text();
  return text ? JSON.parse(text) : null;
}

async function same(a: string, b: string) {
  const digest = async (text: string) =>
    new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
  const [x, y] = await Promise.all([digest(a), digest(b)]);
  return x.reduce((total, byte, index) => total | (byte ^ y[index]), 0) === 0;
}

const reply = (body: unknown, status = 200) => Response.json(body, { status });

Deno.serve(async (request) => {
  try {
    const secret = request.headers.get("x-conecta-secreto") || "";
    if (request.method !== "POST" || secret.length < 32) return reply({ error: "No autorizado" }, 401);
    const { uids = [], title = "CONECTA", body = "", url = "./", tag = "" } = await request.json();
    let job = await rpc("push_job", { p_uids: uids });
    if (!(await same(secret, job.secret))) return reply({ error: "No autorizado" }, 401);

    if (!job.publicKey) {
      const keys = webpush.generateVAPIDKeys();
      await rpc("push_set_keys", { p_public: keys.publicKey, p_private: keys.privateKey });
      job = await rpc("push_job", { p_uids: uids });
    }

    const payload = JSON.stringify({ title, body, url, tag });
    const gone: string[] = [];
    const results = await Promise.all(
      job.subs.map(async (sub: { endpoint: string }) => {
        try {
          const details = webpush.generateRequestDetails(sub, payload, {
            TTL: 86400,
            urgency: "high",
            vapidDetails: { subject: job.subject, publicKey: job.publicKey, privateKey: job.privateKey },
          });
          const response = await fetch(details.endpoint, {
            method: "POST",
            headers: details.headers as Record<string, string>,
            body: details.body as BodyInit,
            redirect: "error",
            signal: AbortSignal.timeout(8000),
          });
          await response.body?.cancel();
          // 404 y 410: el dispositivo ya no existe o quitó el permiso.
          if (response.status === 404 || response.status === 410) gone.push(sub.endpoint);
          else if (!response.ok) console.error("Rechazado", new URL(sub.endpoint).host, response.status);
          return response.ok;
        } catch (error) {
          console.error("Fallo", new URL(sub.endpoint).host, (error as Error).message);
          return false;
        }
      }),
    );
    if (gone.length) await rpc("push_forget", { p_endpoints: gone });
    return reply({ enviados: results.filter(Boolean).length, total: results.length, retirados: gone.length });
  } catch (error) {
    console.error((error as Error).message);
    return reply({ error: "No se pudo enviar" }, 500);
  }
});
