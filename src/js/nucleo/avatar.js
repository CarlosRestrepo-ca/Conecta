// Foto circular de una persona, o sus iniciales si no tiene foto.
import { avatarColor, initialsOf } from "../modulos/grupos/personas.js";
import { getPerson } from "./supabase/index.js";

const fotoDe = (uid) =>
  getPerson(uid)
    .then((persona) => persona?.data().profile?.photo || "")
    .catch(() => "");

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
