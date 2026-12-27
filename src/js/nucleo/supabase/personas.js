// Busca y consulta personas sin descargar la lista completa de la universidad.
import { recallPerson, rememberPerson } from "./cache-usuarios.js";
import { DocSnapshot, fetchByIds, refOf } from "./lecturas.js";
import { collection, db } from "./referencias.js";
import { authReady } from "./sesion.js";
import { supabase } from "./cliente.js";
import { toDataError } from "./errores.js";

const users = () => collection(db, "users");
const toSnapshot = (row) => new DocSnapshot(refOf(users(), row), row);
const COLUMNS = "id,data,version";
const NAME = "data->profile->>name";
const USERNAME = "data->>username";
const VARIANTS = { a: "aáàäâã", e: "eéèëê", i: "iíìïî", o: "oóòöôõ", u: "uúùüû", n: "nñ", c: "cç" };

// "maria" encuentra también "María": cada letra acepta sus variantes con tilde.
export function patternOf(term) {
  return [...String(term || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim().slice(0, 60)]
    .map((letter) => (VARIANTS[letter] ? `[${VARIANTS[letter]}]` : /[\p{L}\p{N}]/u.test(letter) ? letter : /\s/.test(letter) ? "\\s+" : `[${letter === "\\" || letter === "]" || letter === "^" ? `\\${letter}` : letter}]`))
    .join("");
}
// PostgREST exige comillas para los valores con signos, y barra antes de comillas y barras.
const quoted = (value) => `"${value.replace(/[\\"]/g, "\\$&")}"`;

async function run(request) {
  const { data, error } = await request;
  if (error) throw toDataError(error);
  data.forEach((row) => rememberPerson(row.id, Promise.resolve(row)));
  return data.map(toSnapshot);
}

// Personas cuyo nombre o usuario contiene el texto.
export async function searchPeople(term, { max = 12 } = {}) {
  await authReady;
  const pattern = patternOf(term);
  if (!pattern) return [];
  return run(supabase.from("users").select(COLUMNS)
    .or(`${NAME}.imatch.${quoted(pattern)},${USERNAME}.imatch.${quoted(pattern)}`).order("id").limit(max));
}

// Una parte de la lista, para mostrarla poco a poco. `newest` empieza por las cuentas más recientes.
export async function listPeople({ from = 0, size = 40, newest = false } = {}) {
  await authReady;
  let request = supabase.from("users").select(COLUMNS);
  if (newest) request = request.order("created_at", { ascending: false });
  return run(request.order("id").range(from, from + size - 1));
}

// Estudiantes de una misma carrera y semestre.
export async function listClassmates(career, semester) {
  await authReady;
  const found = [];
  for (let from = 0; ; from += 500) {
    const part = await run(supabase.from("users").select(COLUMNS).order("id").range(from, from + 499)
      .or(`data->profile->>career.eq.${quoted(career)},data->>career.eq.${quoted(career)}`)
      .or(`data->profile->>semester.eq.${quoted(semester)},data->>semester.eq.${quoted(semester)}`));
    found.push(...part);
    if (part.length < 500) return found;
  }
}

// Personas concretas, en una sola consulta aunque se pidan desde muchos lugares a la vez.
let waiting = null;
function flush() {
  const batch = waiting;
  waiting = null;
  const ids = [...batch.keys()];
  const load = fetchByIds(users(), ids);
  batch.forEach(({ resolve, reject }, id) => load.then((rows) => resolve(rows.get(id) || null), reject));
}

function requestPerson(id) {
  const saved = recallPerson(id);
  if (saved) return saved;
  if (!waiting) {
    waiting = new Map();
    setTimeout(flush, 15);
  }
  const entry = {};
  const load = new Promise((resolve, reject) => Object.assign(entry, { resolve, reject }));
  waiting.set(id, entry);
  rememberPerson(id, load);
  load.catch(() => { if (recallPerson(id) === load) rememberPerson(id, null); });
  return load;
}

// Mapa de id a documento; quien no existe no aparece.
export async function getPeople(ids) {
  const unique = [...new Set(ids)].filter(Boolean);
  const rows = await Promise.all(unique.map(requestPerson));
  return new Map(rows.filter(Boolean).map((row) => [row.id, toSnapshot(row)]));
}

export const getPerson = async (id) => (await getPeople([id])).get(id) || null;

// Personas que cumplen años en alguno de estos días ("MM-DD"), según lo que cada una permite ver.
export async function peopleBornOn(days) {
  await authReady;
  const pattern = `-(${days.join("|")})$`;
  const [open, reserved] = await Promise.all([
    supabase.from("users").select("id").filter("data->profile->>birthDate", "match", pattern).limit(200),
    supabase.from("user_private").select("user_id").eq("field", "birthDate").filter("value->>0", "match", pattern).limit(200),
  ]);
  if (open.error) throw toDataError(open.error);
  // Si no se pueden leer las fechas reservadas, se muestran al menos las públicas.
  return [...new Set([...open.data.map((row) => row.id), ...(reserved.data || []).map((row) => row.user_id)])];
}
