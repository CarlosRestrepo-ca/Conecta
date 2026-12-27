// Foto circular de una persona, o sus iniciales si no tiene foto.
import { avatarColor, initialsOf } from "../modulos/grupos/personas.js";
import { db, doc, getDoc } from "./supabase/index.js";

const VIGENCIA_MS = 120000;
const fotos = new Map();

function fotoDe(uid) {
  const guardada = fotos.get(uid);
  if (guardada && Date.now() - guardada.desde < VIGENCIA_MS) return guardada.foto;
  const foto = getDoc(doc(db, "users", uid))
    .then((snap) => snap.data()?.profile?.photo || "")
    .catch(() => "");
  fotos.set(uid, { desde: Date.now(), foto });
  return foto;
}

export function crearAvatar(uid, nombre) {
  const avatar = document.createElement("span");
  avatar.className = "avatar";
  avatar.setAttribute("aria-hidden", "true");
  avatar.dataset.noTranslate = "";
  avatar.style.backgroundColor = avatarColor(uid);
  avatar.textContent = initialsOf(nombre);
  if (uid)
    fotoDe(uid).then((url) => {
      if (!url) return;
      const foto = document.createElement("img");
      foto.alt = "";
      foto.decoding = "async";
      foto.onload = () => avatar.replaceChildren(foto);
      foto.src = url;
    });
  return avatar;
}
