// Ventana para reportar una publicación. El reporte llega al panel "Reportes" de la cuenta administradora.
import { getCurrentUser } from "../../nucleo/estado.js";
import { db, doc, getDoc, serverTimestamp, setDoc } from "../../nucleo/supabase/index.js";

const REASONS = [
  ["harassment", "Acoso o amenazas"],
  ["unsafe", "Contenido inapropiado"],
  ["false_info", "Información falsa"],
  ["spam", "Spam o publicidad"],
  ["other", "Otro motivo"],
];

export function openReportPost(postId, postData) {
  const uid = getCurrentUser()?.uid;
  if (!uid) return;
  const dialog = document.createElement("dialog");
  dialog.className = "pb-reporte";
  dialog.setAttribute("aria-labelledby", "reportPostTitle");
  dialog.innerHTML = `<form><h3 id="reportPostTitle">Reportar publicación</h3><p>¿Qué pasa con esta publicación? La persona que la hizo no sabrá quién la reportó.</p><fieldset><legend>Motivo del reporte</legend>${REASONS.map(
    ([value, label]) =>
      `<label><input type="radio" name="reason" value="${value}" required><span>${label}</span></label>`,
  ).join(
    "",
  )}</fieldset><textarea maxlength="300" rows="2" placeholder="Cuéntanos más (opcional)" aria-label="Cuéntanos más (opcional)"></textarea><p class="pb-reporte-aviso" role="status"></p><div class="pb-editor-botones"><button type="button">Cancelar</button><button type="submit">Enviar reporte</button></div></form>`;
  const form = dialog.querySelector("form");
  const notice = dialog.querySelector(".pb-reporte-aviso");
  const [cancel, send] = dialog.querySelectorAll("button");
  cancel.addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close();
  });
  dialog.addEventListener("close", () => dialog.remove());

  const finish = (title, text) => {
    form.replaceChildren();
    const heading = document.createElement("h3");
    heading.id = "reportPostTitle";
    heading.textContent = title;
    const body = document.createElement("p");
    body.setAttribute("role", "status");
    body.textContent = text;
    const buttons = document.createElement("div");
    buttons.className = "pb-editor-botones";
    const done = document.createElement("button");
    done.type = "button";
    done.className = "is-principal";
    done.textContent = "Listo";
    done.addEventListener("click", () => dialog.close());
    buttons.append(done);
    form.append(heading, body, buttons);
    done.focus();
  };

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    send.disabled = true;
    notice.textContent = "";
    try {
      // Un solo reporte por persona y publicación.
      const ref = doc(db, "userReports", `post_${postId}_${uid}`);
      if ((await getDoc(ref)).exists())
        return finish("Ya la reportaste", "Tu reporte anterior ya está con la persona encargada.");
      await setDoc(ref, {
        reporterUid: uid,
        reportedUid: postData.authorId || "",
        postId,
        postText: (postData.text || "").trim().slice(0, 300),
        reason: new FormData(form).get("reason"),
        details: form.querySelector("textarea").value.trim(),
        status: "open",
        createdAt: serverTimestamp(),
      });
      finish("Reporte enviado", "Gracias. La persona encargada revisará la publicación.");
    } catch (error) {
      notice.textContent = `No se pudo enviar el reporte: ${error.message}`;
      send.disabled = false;
    }
  });
  document.body.append(dialog);
  dialog.showModal();
}
