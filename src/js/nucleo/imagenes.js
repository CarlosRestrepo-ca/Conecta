// Imágenes por defecto y carga segura con reemplazo.

// Muestra un avatar o imagen de respaldo si la URL no carga.
export const DEFAULT_AVATAR = "./img/acceso.webp";
export function setImageWithFallback(img, url, fallback = DEFAULT_AVATAR) {
  img.onerror = () => {
    img.onerror = null;
    img.src = fallback;
  };
  img.src = url || fallback;
}

export const DEFAULT_INSTITUTIONAL_COVER = "./img/unicartagena.webp";
