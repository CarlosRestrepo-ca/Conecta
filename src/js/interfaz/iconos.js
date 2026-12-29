// Iconos de línea que comparten publicaciones, comentarios, historias y perfiles.
const TRAZOS = {
  publico:
    '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.7 3.7 5.7 3.7 9s-1.2 6.3-3.7 9c-2.5-2.7-3.7-5.7-3.7-9S9.5 5.7 12 3z"/>',
  amigos:
    '<circle cx="9" cy="8" r="3.6"/><path d="M2.5 20c0-3.8 2.9-6 6.5-6s6.5 2.2 6.5 6M16 4.8a3.6 3.6 0 0 1 0 6.5M18 14.6c2.2.8 3.5 2.7 3.5 5.4"/>',
  privado: '<rect x="4.5" y="10.5" width="15" height="10" rx="2.5"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/>',
  corazon:
    '<path d="M12 20.5S3.5 15.5 3.5 9.4A4.7 4.7 0 0 1 12 6.7a4.7 4.7 0 0 1 8.5 2.7c0 6.1-8.5 11.1-8.5 11.1z"/>',
  comentar: '<path d="M20.5 11.5a8.5 8.5 0 0 1-12.6 7.4L3.5 20.5l1.6-4.3A8.5 8.5 0 1 1 20.5 11.5z"/>',
  compartir: '<path d="M13.5 5.5 20.5 12l-7 6.5v-4c-5 0-8 1.5-10 4.5.5-5.5 3.5-9.2 10-9.7z"/>',
  enviar: '<path d="M4 11.5 20.5 4 14 20.5l-3-6.5z"/><path d="m11 14 9.5-10"/>',
  menu: '<circle cx="5.5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="18.5" cy="12" r="1.3"/>',
  ver: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>',
  mensaje: '<path d="M4 5.5h16v11H11l-4.5 3.5v-3.5H4z"/>',
  sumar:
    '<circle cx="10" cy="8" r="3.8"/><path d="M3 20c0-4 3-6.2 7-6.2 1.5 0 2.8.3 3.9.9M18 14v6M15 17h6"/>',
  amistad:
    '<circle cx="10" cy="8" r="3.8"/><path d="M3 20c0-4 3-6.2 7-6.2 1.5 0 2.8.3 3.9.9M14.5 17.5l2.2 2.2 4.3-4.5"/>',
  reloj: '<circle cx="12" cy="12" r="8.8"/><path d="M12 7v5.2l3.4 2"/>',
  editar: '<path d="m4.5 19.500 1-4.300L16.200 4.500l3.300 3.300L8.800 18.500zM13.800 6.900l3.300 3.300"/>',
  enlace:
    '<path d="M10 14a4 4 0 0 0 5.700 0l3.200-3.200a4 4 0 0 0-5.700-5.700L12 6.300M14 10a4 4 0 0 0-5.700 0l-3.200 3.200a4 4 0 0 0 5.700 5.700l1.200-1.200"/>',
  reportar:
    '<path d="M5.500 21V4M5.500 4.500c4.500-2.300 7.500 2.300 13 0v9.500c-5.500 2.300-8.500-2.300-13 0"/>',
  archivos:
    '<path d="M3.500 18.500v-13h6l2 2.500h9v10.500z"/><path d="m7.500 16 3-3.500 2.200 2.300 1.500-1.500 2.300 2.700"/>',
  pincel:
    '<path d="M12 3.500a8.500 8.500 0 1 0 0 17c1.500 0 2-1 1.500-2.200-.600-1.500.300-2.800 1.900-2.800h2.100c1.700 0 3-1.400 3-3.200C20.500 7.300 16.700 3.500 12 3.500z"/><path d="M7.700 12.500h.01M9.500 8.300h.01M14 7.800h.01M17 11h.01"/>',
  borrar: '<path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l.8 13h9.4l.8-13M10 11v5.5M14 11v5.5"/>',
};

export const icono = (nombre) =>
  `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${TRAZOS[nombre]}</svg>`;
