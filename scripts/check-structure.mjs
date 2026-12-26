// Comprueba la organización del código: descripción en cada archivo, tamaño razonable y todos los estilos enlazados.
import { existsSync, readdirSync, readFileSync } from "node:fs";

const MAX_LINES = 600;
const list = (dir) => readdirSync(dir, { recursive: true }).map((name) => name.replaceAll("\\", "/"));
const problems = [];

for (const name of list("src/js").filter((name) => name.endsWith(".js"))) {
  const text = readFileSync(`src/js/${name}`, "utf8");
  if (!/^\/[/*]/.test(text))
    problems.push(`src/js/${name}: falta el comentario inicial que explica para qué sirve.`);
  const lines = text.split("\n").length;
  if (lines > MAX_LINES)
    problems.push(`src/js/${name}: tiene ${lines} líneas (máximo ${MAX_LINES}). Divídelo.`);
}

const index = readFileSync("src/css/index.css", "utf8");
const linked = new Set([...index.matchAll(/@import "\.\/([^"]+)"/g)].map((match) => match[1]));
for (const name of list("src/css").filter((name) => name.endsWith(".css") && name !== "index.css")) {
  if (!linked.has(name)) problems.push(`src/css/${name}: no está en css/index.css.`);
}
for (const name of linked)
  if (!existsSync(`src/css/${name}`)) problems.push(`css/index.css enlaza ${name}, que no existe.`);

if (problems.length) {
  console.error(problems.join("\n"));
  process.exit(1);
}
console.log("Estructura correcta.");
