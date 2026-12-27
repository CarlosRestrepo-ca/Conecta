// Crea, actualiza y elimina datos, también en lote y en transacción.
import { authReady } from "./sesion.js";
import { refreshAfterWrite } from "./tiempo-real.js";
import { forgetUserData } from "./cache-usuarios.js";
import { DocSnapshot, fetchRow } from "./lecturas.js";
import { doc } from "./referencias.js";
import { mergeFields, splitOps, updateFields } from "./valores.js";
import { toDataError } from "./errores.js";
import { supabase } from "./cliente.js";

/* ---------- Escrituras ---------- */
function makeOp(ref, kind, payload) {
  const op = { t: ref.table, id: ref.id, k: kind };
  if (ref.parentId !== null) op.parent = ref.parentId;
  if (kind === "set" || kind === "create") Object.assign(op, splitOps(payload));
  else if (kind === "merge") op.fields = mergeFields(payload);
  else if (kind === "update") op.fields = updateFields(payload);
  return op;
}

async function commit(ops) {
  if (!ops.length) return;
  await authReady;
  const { error } = await supabase.rpc("fs_commit", { ops });
  if (error) throw toDataError(error);
  ops.forEach((op) => { if (op.t === "users") forgetUserData(op.id); });
  ops.filter((op) => op.k !== "check").forEach(refreshAfterWrite);
}

export async function addDoc(source, data) {
  const ref = doc(source);
  await commit([makeOp(ref, "create", data)]);
  return ref;
}

export const setDoc = (ref, data, options) => commit([makeOp(ref, options?.merge ? "merge" : "set", data)]);
export const updateDoc = (ref, data) => commit([makeOp(ref, "update", data)]);
export const deleteDoc = (ref) => commit([makeOp(ref, "delete")]);
export function writeBatch() {
  const ops = [];
  const batch = {
    set(ref, data, options) { ops.push(makeOp(ref, options?.merge ? "merge" : "set", data)); return batch; },
    update(ref, data) { ops.push(makeOp(ref, "update", data)); return batch; },
    delete(ref) { ops.push(makeOp(ref, "delete")); return batch; },
    commit: () => commit(ops),
  };
  return batch;
}

// Lee, decide y escribe de forma atómica: si algo cambió entre medias, lo repite desde el principio.
export async function runTransaction(_db, action) {
  for (let attempt = 0; ; attempt++) {
    const reads = new Map();
    const ops = [];
    const result = await action({
      async get(ref) {
        const row = await fetchRow(ref);
        reads.set(ref.path, { ref, ver: row ? row.version : 0 });
        return new DocSnapshot(ref, row);
      },
      set(ref, data, options) { ops.push({ path: ref.path, op: makeOp(ref, options?.merge ? "merge" : "set", data) }); },
      update(ref, data) { ops.push({ path: ref.path, op: makeOp(ref, "update", data) }); },
      delete(ref) { ops.push({ path: ref.path, op: makeOp(ref, "delete") }); },
    });
    if (!ops.length) return result;
    const checks = [...reads.values()].map(({ ref, ver }) => ({ ...makeOp(ref, "check"), ver }));
    try {
      await commit([...checks, ...ops.map((item) => item.op)]);
      return result;
    } catch (error) {
      if (error.code !== "aborted" || attempt >= 5) throw error;
      await new Promise((resolve) => setTimeout(resolve, 60 * 2 ** attempt * (0.5 + Math.random())));
    }
  }
}

