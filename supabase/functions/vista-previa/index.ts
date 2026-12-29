// Lee el título, la descripción y la imagen de una página para la vista previa de enlaces.
// Solo para usuarios con sesión. Nunca abre direcciones internas ni descarga más de 600 KB por página o imagen.
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: CORS });
const MAX_BYTES = 600_000;
const usage = new Map<string, { count: number; until: number }>();

async function userOf(request: Request) {
  const authorization = request.headers.get("authorization") || "";
  const apikey = request.headers.get("apikey") || "";
  if (!authorization || !apikey) return "";
  const response = await fetch(`${Deno.env.get("SUPABASE_URL")}/auth/v1/user`, { headers: { authorization, apikey } });
  if (!response.ok) return "";
  return (await response.json()).id || "";
}

function tooMany(user: string) {
  const now = Date.now();
  if (usage.size > 5000) usage.clear();
  const entry = usage.get(user);
  if (!entry || entry.until < now) {
    usage.set(user, { count: 1, until: now + 60_000 });
    return false;
  }
  return ++entry.count > 40;
}

function isPublicAddress(ip: string) {
  if (ip.includes(":")) return /^[23]/.test(ip) && !/^(2001:db8|2001:0?:|2002:)/i.test(ip);
  const [a, b, c] = ip.split(".").map(Number);
  return !(
    a === 0 || a === 10 || a === 127 || a >= 224 ||
    (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && (b === 168 || (b === 0 && (c === 0 || c === 2)))) ||
    (a === 198 && (b === 18 || b === 19 || b === 51)) || (a === 203 && b === 0 && c === 113)
  );
}

async function checkAddress(url: URL) {
  const host = url.hostname;
  if (!["http:", "https:"].includes(url.protocol) || url.port || url.username || url.password)
    throw new Error("dirección no admitida");
  if (!/\.[a-z][a-z0-9-]+$/i.test(host) || /\.(local|localhost|internal|home|lan|arpa)$/i.test(host))
    throw new Error("dirección no admitida");
  const answers = await Promise.all(
    ["A", "AAAA"].map(async (type) => {
      const response = await fetch(`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(host)}&type=${type}`, {
        headers: { accept: "application/dns-json" },
        signal: AbortSignal.timeout(3000),
      });
      const { Answer = [] } = await response.json();
      return Answer.filter((item: { type: number }) => item.type === 1 || item.type === 28).map((item: { data: string }) => item.data);
    }),
  );
  const ips = answers.flat();
  if (!ips.length || !ips.every(isPublicAddress)) throw new Error("dirección no admitida");
}

async function open(start: URL, accept = "text/html,application/xhtml+xml") {
  let url = start;
  for (let step = 0; step < 5; step++) {
    await checkAddress(url);
    const response = await fetch(url, {
      redirect: "manual",
      signal: AbortSignal.timeout(6000),
      headers: {
        "user-agent": "Mozilla/5.0 (compatible; ConectaVistaPrevia/1.0)",
        accept,
        "accept-language": "es,en;q=0.7",
      },
    });
    const next = response.headers.get("location");
    if (response.status < 300 || response.status > 399 || !next) return { response, url };
    await response.body?.cancel();
    url = new URL(next, url);
  }
  throw new Error("demasiadas redirecciones");
}

async function readHtml(response: Response) {
  const type = response.headers.get("content-type") || "";
  if (!response.ok || !/html/i.test(type) || !response.body) {
    await response.body?.cancel();
    return "";
  }
  const reader = response.body.getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
  while (size < MAX_BYTES) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value);
    size += value.length;
  }
  await reader.cancel().catch(() => {});
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const part of parts) {
    bytes.set(part, offset);
    offset += part.length;
  }
  const head = new TextDecoder("latin1").decode(bytes.subarray(0, 3000));
  const charset = /charset=["']?([\w-]+)/i.exec(type)?.[1] || /<meta[^>]+charset=["']?([\w-]+)/i.exec(head)?.[1] || "utf-8";
  try {
    return new TextDecoder(charset).decode(bytes);
  } catch {
    return new TextDecoder().decode(bytes);
  }
}

// Devuelve la imagen dentro de la respuesta; "" si pesa demasiado o no es un formato admitido.
async function readImage(address: string) {
  if (!address) return "";
  try {
    const { response } = await open(new URL(address), "image/webp,image/png,image/jpeg,image/gif");
    const type = (response.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
    if (
      !response.ok || !response.body || !/^image\/(jpeg|png|webp|gif)$/.test(type) ||
      Number(response.headers.get("content-length")) > MAX_BYTES
    ) {
      await response.body?.cancel();
      return "";
    }
    const reader = response.body.getReader();
    let binary = "";
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (binary.length + value.length > MAX_BYTES) {
        await reader.cancel().catch(() => {});
        return "";
      }
      for (let i = 0; i < value.length; i += 8192) binary += String.fromCharCode(...value.subarray(i, i + 8192));
    }
    return binary ? `data:${type};base64,${btoa(binary)}` : "";
  } catch {
    return "";
  }
}

const NAMES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ntilde: "ñ", aacute: "á", eacute: "é", iacute: "í", oacute: "ó", uacute: "ú" };
const clean = (value = "", max = 160) =>
  value
    .replace(/&#(x?)([\da-f]+);/gi, (all, hex, code) => {
      const point = parseInt(code, hex ? 16 : 10);
      return point > 0 && point <= 0x10ffff ? String.fromCodePoint(point) : all;
    })
    .replace(/&(\w+);/g, (all, name) => NAMES[name] ?? all)
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);

function readTags(html: string, page: URL) {
  const meta: Record<string, string> = {};
  for (const [tag] of html.matchAll(/<meta\b[^>]*>/gi)) {
    const attributes: Record<string, string> = {};
    for (const [, name, , a, b, c] of tag.matchAll(/([\w:-]+)\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+))/g))
      attributes[name.toLowerCase()] = a ?? b ?? c ?? "";
    const key = (attributes.property || attributes.name || "").toLowerCase();
    if (key && attributes.content) meta[key] ??= attributes.content;
  }
  const image = clean(meta["og:image:secure_url"] || meta["og:image"] || meta["twitter:image"] || "", 2000);
  let imageUrl = "";
  try {
    const url = new URL(image, page);
    if (image && ["http:", "https:"].includes(url.protocol)) imageUrl = url.href;
  } catch { /* sin imagen */ }
  return {
    title: clean(meta["og:title"] || meta["twitter:title"] || /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1]),
    description: clean(meta["og:description"] || meta["twitter:description"] || meta.description, 220),
    site: clean(meta["og:site_name"], 60) || page.hostname.replace(/^www\./, ""),
    image: imageUrl,
  };
}

// YouTube no entrega sus datos a servidores, pero ofrece este servicio público.
async function readYoutube(url: URL) {
  const response = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(url.href)}`, {
    signal: AbortSignal.timeout(6000),
  });
  if (!response.ok) return null;
  const data = await response.json();
  return { title: clean(data.title), description: clean(data.author_name), site: "YouTube", image: data.thumbnail_url || "" };
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (request.method !== "POST") return reply({ error: "Método no admitido" }, 405);
  try {
    const user = await userOf(request);
    if (!user) return reply({ error: "No autorizado" }, 401);
    if (tooMany(user)) return reply({ error: "Demasiadas solicitudes" }, 429);
    const { url: value } = await request.json();
    if (typeof value !== "string" || value.length > 2000) return reply({ error: "Enlace no válido" }, 400);
    const url = new URL(value);
    if (/^((www|m|music)\.)?youtube\.com$|^youtu\.be$/.test(url.hostname)) {
      const video = await readYoutube(url).catch(() => null);
      if (video) return reply({ ...video, image: await readImage(video.image) });
    }
    const { response, url: page } = await open(url);
    const html = await readHtml(response);
    if (!html) return reply({});
    const tags = readTags(html, page);
    return reply({ ...tags, image: tags.title ? await readImage(tags.image) : "" });
  } catch {
    // Sin vista previa: el chat muestra solo el enlace.
    return reply({});
  }
});
