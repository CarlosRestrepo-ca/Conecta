// Compila CONECTA para publicarla: une y minimiza JS y CSS, inyecta la configuración y añade la política de seguridad (CSP).
import { build, transform } from "esbuild";
import { existsSync } from "node:fs";
import { cp, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";

if (existsSync(".env")) process.loadEnvFile(".env");
const env = (name) => {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Falta la variable ${name}. Mira .env.example.`);
  return value;
};
const config = {
  supabaseUrl: env("SUPABASE_URL").replace(/\/$/, ""),
  supabaseKey: env("SUPABASE_PUBLISHABLE_KEY"),
  cloudinaryCloud: env("CLOUDINARY_CLOUD"),
  cloudinaryPreset: env("CLOUDINARY_PRESET"),
};
// Impide publicar por error una clave secreta.
const role = config.supabaseKey.split(".")[1];
if (
  /^sb_secret_/.test(config.supabaseKey) ||
  (role && Buffer.from(role, "base64url").toString().includes("service_role"))
) {
  throw new Error("SUPABASE_PUBLISHABLE_KEY contiene una clave SECRETA. Usa la clave pública (publishable).");
}

const SRC = "src/";
const OUT = "dist/";
await rm(OUT, { recursive: true, force: true });
await mkdir(OUT, { recursive: true });
let html = await readFile(`${SRC}index.html`, "utf8");
const hash = (text) => createHash("sha256").update(text).digest("hex").slice(0, 10);
const files = [];
async function emit(name, ext, text) {
  const file = `${name}.${hash(text)}.${ext}`;
  await writeFile(OUT + file, text);
  files.push(`./${file}`);
  return file;
}

// CSS: css/index.css define el orden de carga.
const styles = await build({
  entryPoints: [`${SRC}css/index.css`],
  bundle: true,
  minify: true,
  write: false,
  external: ["https://*"],
  outdir: OUT,
  loader: { ".webp": "file" },
  assetNames: "img/[name]",
});
const cssFile = await emit("app", "css", styles.outputFiles.find((file) => file.path.endsWith(".css")).text);
html = html.replace("./css/index.css", `./${cssFile}`);

// JavaScript: js/main.js importa todos los módulos.
const bundle = await build({
  entryPoints: [`${SRC}js/main.js`],
  bundle: true,
  minify: true,
  format: "esm",
  target: "es2022",
  write: false,
  legalComments: "none",
  plugins: [
    {
      name: "conecta",
      setup(b) {
        b.onResolve({ filter: /^https:\/\/cdn\.jsdelivr\.net\/npm\/@supabase\/supabase-js@/ }, () =>
          b.resolve("@supabase/supabase-js", { kind: "import-statement", resolveDir: "." }),
        );
        b.onResolve({ filter: /\/config\.js$/ }, () => ({ path: "config", namespace: "config" }));
        b.onLoad({ filter: /.*/, namespace: "config" }, () => ({
          contents: `export default ${JSON.stringify(config)}`,
          loader: "js",
        }));
      },
    },
  ],
});
const jsFile = await emit("app", "js", bundle.outputFiles[0].text);
html = html.replace(/[ \t]*<script type="module" src="[^"]*main\.js"><\/script>\r?\n?/, "");

// Scripts clásicos: se minimizan por separado porque comparten variables globales.
for (const [tag, name, rest] of [
  ...html.matchAll(/<script src="(?:\.\/)?([\w/-]+\.js)"([^>]*)><\/script>/g),
]) {
  const file = await emit(
    name.split("/").pop().replace(/\.js$/, ""),
    "js",
    (await transform(await readFile(SRC + name, "utf8"), { minifyWhitespace: true, minifySyntax: true }))
      .code,
  );
  html = html.replace(tag, `<script src="./${file}"${rest}></script>`);
}

const api = new URL(config.supabaseUrl);
const origin = api.origin;
const socket = origin.replace(/^http/, "ws");
const csp = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://res.cloudinary.com",
  "media-src 'self' data: blob: https://res.cloudinary.com",
  `connect-src 'self' ${origin} ${socket} https://api.cloudinary.com`,
  "font-src 'self' data:",
  "object-src 'none'",
  "frame-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "worker-src 'self'",
  "manifest-src 'self'",
].join("; ");
html = html
  .replace(/<!--[\s\S]*?-->/g, "")
  .replace(/^\s+/, "")
  .replace(
    /[ \t]*<link rel="preconnect" href="https:\/\/(?:cdn\.jsdelivr\.net|[\w-]+\.supabase\.co)"[^>]*>\r?\n?/g,
    "",
  )
  .replace(
    /(<meta charset="UTF-8"\s*\/?>)/i,
    `$1\n  <meta http-equiv="Content-Security-Policy" content="${csp}" />\n  <link rel="preconnect" href="${origin}" crossorigin />\n  <link rel="modulepreload" href="./${jsFile}" />`,
  )
  .replace("</body>", `<script type="module" src="./${jsFile}"></script>\n</body>`)
  .replace(/^[ \t]*\r?\n/gm, "");
await writeFile(`${OUT}index.html`, html);
await writeFile(`${OUT}404.html`, html);

await cp(`${SRC}manifest.json`, `${OUT}manifest.json`);
await cp(`${SRC}icon.svg`, `${OUT}icon.svg`);
await cp(`${SRC}img`, `${OUT}img`, { recursive: true });
files.push(...(await readdir(`${SRC}img`)).map((name) => `./img/${name}`));
const shell = ["./", "./index.html", "./manifest.json", "./icon.svg", ...files];
let sw = await readFile(`${SRC}sw.js`, "utf8");
if (!/const CACHE_NAME = "[^"]*";/.test(sw)) throw new Error("No se encontró CACHE_NAME en sw.js.");
sw = sw
  .replace(/const CACHE_NAME = "[^"]*";/, `const CACHE_NAME = 'conecta-cache-${hash(html + files.join())}';`)
  .replace(/const APP_SHELL = \[[^\]]*\];/, `const APP_SHELL = ${JSON.stringify(shell)};`);
await writeFile(`${OUT}sw.js`, (await transform(sw, { minify: true })).code);

// Cabeceras para Netlify o Cloudflare Pages (GitHub Pages las ignora y usa la CSP del HTML).
await writeFile(
  `${OUT}_headers`,
  `/*
  Content-Security-Policy: ${csp}; frame-ancestors 'none'
  X-Frame-Options: DENY
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: camera=(), geolocation=(), payment=(), microphone=(self)
  Strict-Transport-Security: max-age=31536000; includeSubDomains
/sw.js
  Cache-Control: no-cache
/app.*
  Cache-Control: public, max-age=31536000, immutable
`,
);
await writeFile(`${OUT}.nojekyll`, "");
console.log(`Listo en dist/: ${files.length} archivos.`);
