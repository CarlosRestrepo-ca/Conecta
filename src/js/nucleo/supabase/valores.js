// Fechas y operaciones especiales: hora del servidor, incrementos y listas.

/* ---------- Valores ---------- */
export class Timestamp {
  constructor(ms) { this.ms = ms; this.seconds = Math.floor(ms / 1000); this.nanoseconds = (ms % 1000) * 1e6; }
  toMillis() { return this.ms; }
  toDate() { return new Date(this.ms); }
  valueOf() { return this.ms; }
  toJSON() { return { seconds: this.seconds, nanoseconds: this.nanoseconds }; }
  static now() { return new Timestamp(Date.now()); }
  static fromDate(date) { return new Timestamp(date.getTime()); }
  static fromMillis(ms) { return new Timestamp(ms); }
}

class FieldOp { constructor(k, v) { this.k = k; this.v = v; } }

export const serverTimestamp = () => new FieldOp("now");
export const increment = (n) => new FieldOp("inc", n);
export const arrayUnion = (...items) => new FieldOp("union", items);
export const arrayRemove = (...items) => new FieldOp("remove", items);
export const deleteField = () => new FieldOp("delete");
const isPlain = (v) => v !== null && typeof v === "object" && !Array.isArray(v)
  && !(v instanceof Date) && !(v instanceof Timestamp) && !(v instanceof FieldOp);
export function encode(v) {
  if (v instanceof Timestamp) return { __ts: v.ms };
  if (v instanceof Date) return { __ts: v.getTime() };
  if (Array.isArray(v)) return v.map(encode);
  if (isPlain(v)) return Object.fromEntries(Object.entries(v).filter(([, x]) => x !== undefined).map(([k, x]) => [k, encode(x)]));
  return v;
}

export function decode(v) {
  if (Array.isArray(v)) return v.map(decode);
  if (v && typeof v === "object") {
    if (typeof v.__ts === "number") return new Timestamp(v.__ts);
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, decode(x)]));
  }
  return v;
}

// Separa los valores normales de las operaciones que resuelve el servidor (hora, incrementos, listas).
export function splitOps(data) {
  const fields = [];
  const walk = (value, path) => {
    const out = {};
    for (const [key, item] of Object.entries(value)) {
      if (item === undefined) continue;
      if (item instanceof FieldOp) fields.push({ p: [...path, key], k: item.k, v: encode(item.v) });
      else if (isPlain(item)) out[key] = walk(item, [...path, key]);
      else out[key] = encode(item);
    }
    return out;
  };
  return { data: walk(data, []), fields };
}

export function mergeFields(data) {
  const fields = [];
  const walk = (value, path) => {
    for (const [key, item] of Object.entries(value)) {
      if (item === undefined) continue;
      const p = [...path, key];
      if (item instanceof FieldOp) fields.push({ p, k: item.k, v: encode(item.v) });
      else if (isPlain(item) && Object.keys(item).length) walk(item, p);
      else fields.push({ p, k: "set", v: encode(item) });
    }
  };
  walk(data, []);
  return fields;
}

export function updateFields(data) {
  const fields = [];
  for (const [key, item] of Object.entries(data)) {
    if (item === undefined) continue;
    const p = key.split(".");
    if (item instanceof FieldOp) { fields.push({ p, k: item.k, v: encode(item.v) }); continue; }
    if (isPlain(item)) {
      const split = splitOps(item);
      fields.push({ p, k: "set", v: split.data }, ...split.fields.map((f) => ({ ...f, p: [...p, ...f.p] })));
    } else fields.push({ p, k: "set", v: encode(item) });
  }
  return fields;
}

