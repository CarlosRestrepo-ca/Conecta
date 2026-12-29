// Menú (°°°) de una publicación: copiar enlace, editar, eliminar o reportar.
import { icono } from "../../interfaz/iconos.js";
import { getCurrentUser } from "../../nucleo/estado.js";
import { db, deleteDoc, doc, serverTimestamp, updateDoc } from "../../nucleo/supabase/index.js";
import { openReportPost } from "./reportar.js";

const PUBLIC_URL = "https://carlosrestrepo-ca.github.io/Conecta/";

// Enlace directo. Dentro de un editor (vista previa en un marco) se usa la dirección publicada.
export function postLink(postId) {
  const url = new URL(window.top === window ? window.location.href : PUBLIC_URL);
  url.search = "";
  url.hash = `post_${postId}`;
  return url.href;
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Navegadores que no dan acceso al portapapeles.
    const field = document.createElement("textarea");
    field.value = text;
    field.readOnly = true;
    field.style.cssText = "position:fixed;top:0;left:0;opacity:0";
    document.body.append(field);
    field.select();
    const copied = document.execCommand("copy");
    field.remove();
    return copied;
  }
}

function menuOption(name, label, action, className = "") {
  const option = document.createElement("button");
  option.type = "button";
  option.className = `pb-opcion ${className}`.trim();
  option.innerHTML = `${icono(name)}<span>${label}</span>`;
  option.addEventListener("click", () => action(option));
  return option;
}

export function createPostMenu(postId, postData) {
  const wrap = document.createElement("div");
  wrap.className = "pb-menu";
  const button = document.createElement("button");
  button.type = "button";
  button.className = "pb-menu-boton";
  button.title = "Opciones de publicación";
  button.setAttribute("aria-label", "Opciones de publicación");
  button.setAttribute("aria-expanded", "false");
  button.innerHTML = icono("menu");
  const menu = document.createElement("div");
  menu.className = "pb-menu-lista";
  menu.hidden = true;

  const closeOutside = (event) => {
    if (!wrap.contains(event.target)) toggle(false);
  };
  function toggle(open) {
    menu.hidden = !open;
    button.setAttribute("aria-expanded", String(open));
    document[open ? "addEventListener" : "removeEventListener"]("click", closeOutside, true);
  }

  menu.append(
    menuOption("enlace", "Copiar enlace", async (option) => {
      const link = postLink(postId);
      if (!(await copyText(link))) {
        toggle(false);
        prompt("Copia el enlace de la publicación:", link);
        return;
      }
      const label = option.querySelector("span");
      label.textContent = "¡Enlace copiado!";
      setTimeout(() => {
        label.textContent = "Copiar enlace";
        toggle(false);
      }, 1100);
    }),
  );
  if (getCurrentUser()?.uid === postData.authorId) {
    // El texto de una encuesta es su pregunta: no se cambia para respetar los votos.
    if (!postData.poll)
      menu.append(
        menuOption("editar", "Editar texto", () => {
          toggle(false);
          openPostEditor(wrap.closest(".post"), postId);
        }),
      );
    menu.append(
      menuOption(
        "borrar",
        "Eliminar publicación",
        async () => {
          toggle(false);
          if (!confirm("¿Eliminar esta publicación?")) return;
          try {
            await deleteDoc(doc(db, "posts", postId));
            // En el perfil no hay escucha en vivo: se retira aquí.
            wrap.closest("#profileUserPosts .post")?.remove();
          } catch (error) {
            alert("Error eliminando publicación: " + error.message);
          }
        },
        "is-danger",
      ),
    );
  } else {
    menu.append(
      menuOption(
        "reportar",
        "Reportar publicación",
        () => {
          toggle(false);
          openReportPost(postId, wrap.closest(".post")?._postData || postData);
        },
        "is-danger",
      ),
    );
  }
  button.addEventListener("click", () => toggle(menu.hidden));
  wrap.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || menu.hidden) return;
    toggle(false);
    button.focus();
  });
  wrap.append(button, menu);
  return wrap;
}

// Cambia el texto en la misma tarjeta. showText vuelve a dibujarlo (publicacion.js).
function openPostEditor(post, postId) {
  if (!post) return;
  const open = post.querySelector(".pb-editor textarea");
  if (open) return open.focus();
  const original = post._postData.text?.trim() || "";
  const hasMedia = Boolean(post._postData.video || post._postData.image || post._postData.images?.length);

  const form = document.createElement("form");
  form.className = "pb-editor";
  form.innerHTML =
    '<textarea rows="3" aria-label="Texto de la publicación"></textarea><p class="pb-editor-aviso" role="status"></p><div class="pb-editor-botones"><button type="button">Cancelar</button><button type="submit">Guardar</button></div>';
  const field = form.querySelector("textarea");
  const notice = form.querySelector("p");
  const [cancel, save] = form.querySelectorAll("button");
  field.value = original;
  const fit = () => {
    field.style.height = "auto";
    field.style.height = `${Math.min(field.scrollHeight + 2, 320)}px`;
  };
  field.addEventListener("input", () => {
    notice.textContent = "";
    fit();
  });
  const close = () => {
    form.remove();
    post.classList.remove("is-editing");
  };
  cancel.addEventListener("click", close);
  form.addEventListener("keydown", (event) => {
    if (event.key === "Escape") close();
  });
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const text = field.value.trim();
    if (text === original) return close();
    if (!text && !hasMedia) {
      notice.textContent = "Escribe un texto para la publicación.";
      return;
    }
    save.disabled = true;
    save.textContent = "Guardando…";
    try {
      await updateDoc(doc(db, "posts", postId), { text, editedAt: serverTimestamp() });
      close();
      // La misma publicación puede verse a la vez en el inicio y en el perfil.
      document.querySelectorAll(`.post[data-post-id="${CSS.escape(postId)}"]`).forEach((item) => {
        item._postData = { ...item._postData, text, editedAt: item._postData.editedAt || true };
        item.showText?.();
      });
    } catch (error) {
      notice.textContent = `No se pudo guardar: ${error.message}`;
      save.disabled = false;
      save.textContent = "Guardar";
    }
  });
  post.querySelector(".pb-cabecera").after(form);
  post.classList.add("is-editing");
  fit();
  field.focus();
  field.setSelectionRange(original.length, original.length);
}
