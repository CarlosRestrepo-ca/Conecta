// Ventana para elegir una contraseña nueva al volver desde el correo.
import { toAuthError } from "./cuentas.js";
import { supabase } from "./cliente.js";

// Ventana para elegir la contraseña nueva al volver desde el enlace del correo.
export function askNewPassword() {
  if (document.getElementById("newPasswordDialog")) return;
  const dialog = document.createElement("dialog");
  dialog.id = "newPasswordDialog";
  dialog.style.cssText = "border:0;border-radius:18px;padding:24px;max-width:min(92vw,360px);box-shadow:0 20px 60px rgba(0,0,0,.35);font-family:system-ui,sans-serif;color:#0f172a;background:#fff";
  dialog.innerHTML = `<form style="display:grid;gap:12px"><strong style="font-size:18px">Elige tu nueva contraseña</strong>
    <input type="password" autocomplete="new-password" minlength="8" required aria-label="Nueva contraseña" placeholder="Mínimo 8 caracteres" style="padding:12px;border:1px solid #cbd5e1;border-radius:10px;font-size:16px;color:#0f172a;background:#fff">
    <p role="alert" style="margin:0;color:#b91c1c;font-size:14px"></p>
    <button type="submit" style="padding:12px;border:0;border-radius:10px;background:#2176ff;color:#fff;font-weight:600;cursor:pointer">Guardar contraseña</button></form>`;
  dialog.querySelector("form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const { error } = await supabase.auth.updateUser({ password: dialog.querySelector("input").value });
    if (error) { dialog.querySelector("p").textContent = toAuthError(error).message; return; }
    dialog.close();
    dialog.remove();
    alert("Contraseña actualizada.");
  });
  document.body.appendChild(dialog);
  dialog.showModal();
}

