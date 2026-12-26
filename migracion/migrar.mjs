// Pasa las cuentas y los datos de CONECTA de Firebase a Supabase. Firebase solo se lee: nunca se modifica.
import { readFileSync, existsSync } from "node:fs";
import { createInterface } from "node:readline/promises";
import { IGNORED, ROOT, SUB, prepare, readHashParams, toAccount, toRow } from "./convertir.mjs";

const DIR = new URL("./claves/", import.meta.url);
const mode = process.argv[2];
const repeat = process.argv.includes("--repetir");
const count = (tables, name) => tables[name]?.length || 0;

export async function readAccounts(auth, params) {
  const accounts = [];
  let token;
  do {
    const page = await auth.listUsers(1000, token);
    accounts.push(...page.users.map((user) => toAccount(user, params)));
    token = page.pageToken;
  } while (token);
  return accounts;
}

export async function readData(db) {
  const tables = {};
  const unknown = new Map();
  const add = (snapshot) => {
    for (const item of snapshot.docs) {
      const result = toRow(item.ref.path, item.data(), item.createTime?.toDate());
      if (result) (tables[result.table] ||= []).push(result.row);
      else {
        const kind = item.ref.path
          .split("/")
          .filter((_, index) => index % 2 === 0)
          .join("/");
        if (!IGNORED.has(kind)) unknown.set(kind, (unknown.get(kind) || 0) + 1);
      }
    }
  };
  for (const collection of await db.listCollections()) add(await collection.get());
  for (const name of new Set(Object.keys(SUB).map((key) => key.split("/")[1]))) {
    if (!ROOT[name]) add(await db.collectionGroup(name).get());
  }
  return { tables, unknown };
}

async function call(request) {
  const { data, error } = await request;
  if (error) throw new Error(error.message);
  return data;
}

export async function writeAccounts(supabase, accounts) {
  const total = { nuevas: 0, enlazadas: 0, omitidas: [] };
  for (let i = 0; i < accounts.length; i += 100) {
    const result = await call(supabase.rpc("importar_cuentas", { cuentas: accounts.slice(i, i + 100) }));
    total.nuevas += result.nuevas;
    total.enlazadas += result.enlazadas;
    total.omitidas.push(...result.omitidas);
  }
  return total;
}

export async function writeTable(supabase, table, rows) {
  const conflict = rows[0]?.parent_id === undefined ? "id" : "parent_id,id";
  const rejected = [];
  const save = async (batch) => {
    try {
      await call(supabase.from(table).upsert(batch, { onConflict: conflict }));
    } catch (error) {
      if (batch.length === 1) return void rejected.push(`${table}/${batch[0].id}: ${error.message}`);
      const half = Math.ceil(batch.length / 2);
      await save(batch.slice(0, half));
      await save(batch.slice(half));
    }
  };
  let batch = [];
  let size = 0;
  for (const row of rows) {
    const length = JSON.stringify(row).length;
    if (batch.length && (batch.length >= 200 || size + length > 1_500_000)) {
      await save(batch);
      batch = [];
      size = 0;
    }
    batch.push(row);
    size += length;
  }
  if (batch.length) await save(batch);
  return rejected;
}

async function main() {
  if (!["--ensayo", "--cuenta", "--todo"].includes(mode))
    throw new Error("Usa: npm run ensayo, npm run mi-cuenta -- correo, o npm run todo.");
  for (const name of ["firebase.json", "parametros.txt", "supabase.env"]) {
    if (!existsSync(new URL(name, DIR)))
      throw new Error(`Falta el archivo migracion/claves/${name}. Mira LEEME.md.`);
  }
  const env = Object.fromEntries(
    [...readFileSync(new URL("supabase.env", DIR), "utf8").matchAll(/^\s*(\w+)\s*=\s*(\S+)/gm)].map((m) => [
      m[1],
      m[2],
    ]),
  );
  if (!env.SUPABASE_URL || !env.SUPABASE_SECRET_KEY)
    throw new Error("supabase.env necesita SUPABASE_URL y SUPABASE_SECRET_KEY.");
  const params = readHashParams(readFileSync(new URL("parametros.txt", DIR), "utf8"));

  const { cert, initializeApp } = await import("firebase-admin/app");
  const { getAuth } = await import("firebase-admin/auth");
  const { getFirestore } = await import("firebase-admin/firestore");
  const { createClient } = await import("@supabase/supabase-js");
  const app = initializeApp({
    credential: cert(JSON.parse(readFileSync(new URL("firebase.json", DIR), "utf8"))),
  });
  const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_SECRET_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const already = async (table) => {
    const { count: total, error } = await supabase.from(table).select("id", { count: "exact", head: true });
    if (error) throw new Error(`No se pudo consultar Supabase: ${error.message}`);
    return total;
  };
  await already("users");

  console.log("Leyendo las cuentas de Firebase…");
  const accounts = await readAccounts(getAuth(app), params);
  if (mode === "--cuenta") {
    const email = String(process.argv[3] || "").toLowerCase();
    const account = accounts.find((item) => item.email.toLowerCase() === email);
    if (!account) throw new Error(`No hay ninguna cuenta con el correo "${email}" en Firebase.`);
    const profile = await getFirestore(app).doc(`users/${account.uid}`).get();
    await writeAccounts(supabase, [account]);
    if (profile.exists) {
      const rejected = await writeTable(supabase, "users", [
        toRow(profile.ref.path, profile.data(), profile.createTime?.toDate()).row,
      ]);
      if (rejected.length) throw new Error(rejected[0]);
    }
    return console.log(`Listo. Entra en CONECTA con ${email} y tu contraseña de siempre.`);
  }

  console.log("Leyendo los datos de Firebase…");
  const { tables, unknown } = await readData(getFirestore(app));
  const notes = prepare(tables);
  const without = {
    correo: accounts.filter((a) => !a.email).length,
    clave: accounts.filter((a) => a.email && !a.password).length,
  };
  console.log(`\nCuentas: ${accounts.length}`);
  Object.values({
    ...ROOT,
    ...Object.fromEntries(Object.entries(SUB).map(([key, [table]]) => [key, table])),
  }).forEach((table) => console.log(`  ${table}: ${count(tables, table)}`));
  if (without.correo) notes.push(`${without.correo} cuentas sin correo no se pueden pasar.`);
  if (without.clave)
    notes.push(
      `${without.clave} cuentas no tienen contraseña: tendrán que usar "¿Olvidaste tu contraseña?".`,
    );
  unknown.forEach((total, kind) =>
    notes.push(`La colección "${kind}" (${total}) no la usa CONECTA y no se pasa.`),
  );
  notes.forEach((note) => console.log(`Aviso: ${note}`));
  if (mode === "--ensayo") return console.log("\nEnsayo terminado. No se cambió nada.");

  if (!repeat && (await already("posts")) > 0)
    throw new Error(
      "Supabase ya tiene publicaciones. Si repites la copia, se sobrescribirá lo que coincida. Para seguir: npm run todo -- --repetir",
    );
  const ask = createInterface({ input: process.stdin, output: process.stdout });
  const answer = await ask.question(`\nSe copiarán a ${env.SUPABASE_URL}. Escribe SI para continuar: `);
  ask.close();
  if (answer.trim().toUpperCase().replace("Í", "I") !== "SI")
    return console.log("Cancelado. No se cambió nada.");

  const result = await writeAccounts(supabase, accounts);
  console.log(
    `Cuentas nuevas: ${result.nuevas}. Enlazadas con una existente: ${result.enlazadas}. Omitidas: ${result.omitidas.length}.`,
  );
  const rejected = [];
  const order = [...Object.values(ROOT), ...Object.values(SUB).map(([table]) => table)];
  for (const table of order) {
    if (!count(tables, table)) continue;
    const failed = await writeTable(supabase, table, tables[table]);
    rejected.push(...failed);
    console.log(
      `  ${table}: ${count(tables, table) - failed.length} copiados de ${count(tables, table)} (ahora hay ${await already(table)})`,
    );
  }
  if (rejected.length)
    console.log(`\nNo se pudieron copiar ${rejected.length}:\n${rejected.slice(0, 50).join("\n")}`);
  console.log(
    "\nMigración terminada. Borra la carpeta migracion/claves y elimina las claves en Firebase y Supabase.",
  );
}

if (process.argv[1] && import.meta.url.endsWith("/migrar.mjs") && process.argv[1].endsWith("migrar.mjs")) {
  main().catch((error) => {
    console.error(`\nNo se pudo continuar: ${error.message}`);
    process.exitCode = 1;
  });
}
