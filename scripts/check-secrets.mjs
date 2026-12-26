// Busca claves en los archivos que se van a subir. Falla si encuentra alguna.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const RULES = [
  ["clave de Supabase", /sb_(?:secret|publishable)_[A-Za-z0-9_-]{16,}/],
  ["token JWT", /eyJ[A-Za-z0-9_-]{15,}\.eyJ[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{15,}/],
  ["clave de Google o Firebase", /AIza[0-9A-Za-z_-]{30,}/],
  ["clave privada", /-----BEGIN (?:[A-Z]+ )?PRIVATE KEY-----/],
  ["token de GitHub", /\bgh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{40,}/],
  ["clave de API", /\bsk-[A-Za-z0-9_-]{20,}/],
  ["dirección del proyecto", /https:\/\/[a-z]{20}\.supabase\.co/],
  ["preset de Cloudinary", /cloudinaryPreset:\s*"(?!tu-)[^"]+"/],
];
const files = execFileSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard"], {
  encoding: "utf8",
})
  .split("\0")
  .filter(Boolean);
let found = 0;
for (const file of files) {
  if (/(^|\/)(package-lock\.json|LICENSE)$/.test(file)) continue;
  let text;
  try {
    text = readFileSync(file, "utf8");
  } catch {
    continue;
  }
  text.split("\n").forEach((line, index) => {
    for (const [name, rule] of RULES)
      if (rule.test(line)) {
        found++;
        console.error(`${file}:${index + 1} contiene una ${name}`);
      }
  });
}
if (found) process.exit(1);
console.log(`Sin claves expuestas en ${files.length} archivos.`);
