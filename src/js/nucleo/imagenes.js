// Imágenes por defecto y carga segura con reemplazo.

// Muestra un avatar o imagen de respaldo si la URL no carga.
const defaultAvatarUrl = "https://uploads.onecompiler.io/44amdv2fa/44amdvnzz/acceso.png";
export function setImageWithFallback(img, url, fallback = defaultAvatarUrl) {
  img.onerror = () => {
    img.onerror = null;
    img.src = fallback;
  };
  img.src = url || fallback;
}

export const DEFAULT_INSTITUTIONAL_COVER =
  "https://uploads.onecompiler.io/448k9pkeq/448kbzjkm/Logo_Oficial_Unicartagena.png";
