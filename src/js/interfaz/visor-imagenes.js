// Visor de imágenes a pantalla completa.

const imageLightbox = document.getElementById("imageLightbox");
const imageLightboxGallery = document.getElementById("imageLightboxGallery");
const closeImageLightboxBtn = document.getElementById("closeImageLightbox");
let previousBodyOverflow = "";
let imageLightboxReturnFocus = null;
export function openImageLightbox(imageUrls, selectedIndex = 0) {
  if (!imageLightbox || !imageLightboxGallery || !imageUrls.length) return;
  imageLightboxGallery.replaceChildren();
  const images = imageUrls.map((url, index) => {
    const image = document.createElement("img");
    image.src = url;
    image.alt = `Imagen ${index + 1} de ${imageUrls.length}`;
    image.decoding = "async";
    image.loading = index === selectedIndex ? "eager" : "lazy";
    imageLightboxGallery.appendChild(image);
    return image;
  });
  imageLightboxReturnFocus = document.activeElement;
  previousBodyOverflow = document.body.style.overflow;
  document.body.style.overflow = "hidden";
  imageLightbox.classList.remove("hidden");
  imageLightbox.setAttribute("aria-hidden", "false");
  closeImageLightboxBtn?.focus();
  requestAnimationFrame(() => {
    imageLightboxGallery.scrollTo({ top: images[selectedIndex]?.offsetTop || 0, behavior: "smooth" });
  });
}

export function closeImageLightbox() {
  if (!imageLightbox) return;
  imageLightbox.classList.add("hidden");
  imageLightbox.setAttribute("aria-hidden", "true");
  document.body.style.overflow = previousBodyOverflow;
  if (imageLightboxReturnFocus?.isConnected) imageLightboxReturnFocus.focus();
  imageLightboxReturnFocus = null;
}

export function iniciarVisorImagenes() {
  closeImageLightboxBtn?.addEventListener("click", closeImageLightbox);
  imageLightbox?.addEventListener("click", (event) => {
    if (event.target.dataset.closeLightbox === "true") closeImageLightbox();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && imageLightbox && !imageLightbox.classList.contains("hidden")) {
      closeImageLightbox();
    }
  });
}
