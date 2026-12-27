// Ilustraciones de las cartas de cumpleaños: jardín para ella y noche de gala para él.
const vuelta = (n, dibujar) => Array.from({ length: n }, (_, i) => dibujar(i, (360 / n) * i)).join("");

// Peonía: varias capas de pétalos con luz y sombra propias.
function flor(p, x, y, escala, tono) {
  const capas = [
    [9, 21, 15, 20],
    [8, 14, 12, 16],
    [6, 8, 9, 11],
    [4, 3, 6, 7],
  ];
  const petalos = capas
    .map(([n, distancia, rx, ry], capa) =>
      vuelta(
        n,
        (i, giro) =>
          `<ellipse cy="${-distancia}" rx="${rx}" ry="${ry}" transform="rotate(${giro + capa * 23})" fill="url(#${p}petalo${tono})" stroke="#fff" stroke-opacity=".32" stroke-width=".7"/>`,
      ),
    )
    .join(`<circle r="15" fill="#7d1746" opacity=".1"/>`);
  return `<g transform="translate(${x} ${y}) scale(${escala})" filter="url(#${p}sombra)">${petalos}<circle r="4.5" fill="url(#${p}oro)"/></g>`;
}

const hoja = (p, x, y, giro, escala) =>
  `<g transform="translate(${x} ${y}) rotate(${giro}) scale(${escala})"><path d="M0 0C12-20 34-24 58-6 36 10 14 12 0 0Z" fill="url(#${p}hoja)"/><path d="M4-1C20-8 36-10 52-6" stroke="#e5f5dc" stroke-opacity=".6" fill="none"/></g>`;

const vela = (p, x, y, color) =>
  `<g transform="translate(${x} ${y})"><circle cy="-8" r="20" fill="url(#${p}halo)"/><rect x="-3" width="6" height="25" rx="2" fill="${color}"/><path d="M-3 7 3 3v4l-6 4zM-3 16l6-4v4l-6 4z" fill="#fff" opacity=".75"/><path class="bc-llama" d="M0-17C6-9 5-1 0-1S-6-9 0-17Z" fill="url(#${p}llama)"/></g>`;

const comunes = (p) => `
  <linearGradient id="${p}oro" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#fff3c4"/><stop offset=".45" stop-color="#e9b44c"/><stop offset="1" stop-color="#9a6414"/></linearGradient>
  <linearGradient id="${p}llama" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#ff9d2e"/><stop offset="1" stop-color="#fff6b8"/></linearGradient>
  <radialGradient id="${p}halo"><stop stop-color="#ffe9a0" stop-opacity=".95"/><stop offset="1" stop-color="#ffcf6b" stop-opacity="0"/></radialGradient>
  <filter id="${p}sombra" x="-40%" y="-40%" width="180%" height="190%"><feDropShadow dy="4" stdDeviation="4" flood-color="#2a0b2c" flood-opacity=".32"/></filter>`;

function piso(p, y, ancho, alto, crema) {
  const x = 200 - ancho / 2;
  const n = Math.round(ancho / 17);
  const paso = ancho / n;
  const gotas = Array.from({ length: n }, (_, i) => {
    const cx = x + paso * (i + 0.5);
    return `<path d="M${cx - paso / 2} ${y}v${8 + (i % 3) * 5}a${paso / 2} ${paso / 2} 0 0 0 ${paso} 0V${y}Z" fill="${crema}"/>`;
  }).join("");
  const perlas = Array.from(
    { length: n + 1 },
    (_, i) => `<circle cx="${x + paso * i}" cy="${y + alto}" r="4" fill="url(#${p}perla)"/>`,
  ).join("");
  return `<path d="M${x} ${y}v${alto}a${ancho / 2} 11 0 0 0 ${ancho} 0V${y}Z" fill="url(#${p}bizcocho)"/><g>${gotas}</g><ellipse cx="200" cy="${y}" rx="${ancho / 2}" ry="11" fill="url(#${p}tapa)"/>${perlas}`;
}

function jardin(p) {
  const petalosAlAire = [
    [44, 40, 20],
    [96, 74, 80],
    [318, 36, 140],
    [362, 86, 40],
    [276, 66, 200],
    [130, 26, 300],
  ]
    .map(
      ([x, y, g]) =>
        `<path d="M0-9C8-6 8 5 0 9-7 5-8-6 0-9Z" transform="translate(${x} ${y}) rotate(${g})" fill="url(#${p}petalo1)" opacity=".9"/>`,
    )
    .join("");
  return `<defs>${comunes(p)}
    <linearGradient id="${p}cielo" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#8f2f6b"/><stop offset=".5" stop-color="#e8708f"/><stop offset="1" stop-color="#ffd3b8"/></linearGradient>
    <radialGradient id="${p}petalo1" cy=".25"><stop stop-color="#fff0f3"/><stop offset=".6" stop-color="#ffabc0"/><stop offset="1" stop-color="#e0597f"/></radialGradient>
    <radialGradient id="${p}petalo2" cy=".25"><stop stop-color="#ffe0e8"/><stop offset=".55" stop-color="#e35d8b"/><stop offset="1" stop-color="#9c1f56"/></radialGradient>
    <radialGradient id="${p}petalo3" cy=".25"><stop stop-color="#fffdf6"/><stop offset=".6" stop-color="#ffe2c9"/><stop offset="1" stop-color="#f0a585"/></radialGradient>
    <linearGradient id="${p}hoja" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#8fbf8a"/><stop offset="1" stop-color="#2f6a53"/></linearGradient>
    <linearGradient id="${p}bizcocho"><stop stop-color="#d9688c"/><stop offset=".3" stop-color="#ffc2d1"/><stop offset=".55" stop-color="#ffb0c4"/><stop offset="1" stop-color="#b8436c"/></linearGradient>
    <linearGradient id="${p}crema" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#fffaf5"/><stop offset="1" stop-color="#ffe6e2"/></linearGradient>
    <radialGradient id="${p}tapa"><stop stop-color="#fff"/><stop offset="1" stop-color="#ffe9e6"/></radialGradient>
    <radialGradient id="${p}perla" cx=".35" cy=".3"><stop stop-color="#fff"/><stop offset="1" stop-color="#e8a3a9"/></radialGradient></defs>
  <rect width="400" height="240" fill="url(#${p}cielo)"/>
  <circle cx="200" cy="104" r="150" fill="url(#${p}halo)" opacity=".75"/>
  <circle cx="200" cy="112" r="92" fill="none" stroke="url(#${p}oro)" stroke-width="2.5"/><circle cx="200" cy="112" r="98" fill="none" stroke="url(#${p}oro)" stroke-width=".8"/>
  ${petalosAlAire}
  <ellipse cx="200" cy="222" rx="118" ry="14" fill="#7d1746" opacity=".28"/>
  <g filter="url(#${p}sombra)"><ellipse cx="200" cy="212" rx="104" ry="13" fill="url(#${p}oro)"/><ellipse cx="200" cy="208" rx="98" ry="10" fill="#fff4e2"/>
  ${piso(p, 154, 148, 48, `url(#${p}crema)`)}${piso(p, 108, 96, 40, `url(#${p}crema)`)}</g>
  ${vela(p, 176, 80, "#ff7da1")}${vela(p, 200, 76, "#f2b04a")}${vela(p, 224, 80, "#ff7da1")}
  ${hoja(p, 64, 196, -150, 1)}${hoja(p, 96, 188, -62, 0.9)}${hoja(p, 336, 196, -30, 1)}${hoja(p, 306, 188, -118, 0.9)}
  ${flor(p, 28, 176, 0.95, 3)}${flor(p, 372, 172, 0.95, 1)}${flor(p, 72, 204, 1.2, 2)}${flor(p, 326, 206, 1.2, 2)}${flor(p, 116, 224, 0.8, 1)}${flor(p, 284, 226, 0.8, 3)}${flor(p, 20, 226, 0.9, 1)}${flor(p, 380, 226, 0.9, 3)}`;
}

function fuego(x, y, radio, color) {
  return `<g transform="translate(${x} ${y})" stroke="${color}" stroke-linecap="round">${vuelta(
    16,
    (i, g) => {
      const r = radio * (i % 2 ? 0.72 : 1);
      return `<path d="M0 ${-r * 0.35}V${-r}" transform="rotate(${g})" stroke-width="1.6" opacity=".85"/><circle cy="${-r - 4}" r="1.9" transform="rotate(${g})" fill="#fff6d8" stroke="none"/>`;
    },
  )}</g>`;
}

const globo = (p, x, y, escala, tono, curva) =>
  `<path d="M${x} ${y + 42 * escala}Q${x + curva} ${y + 90} 200 178" stroke="#e9c77b" stroke-width="1.2" fill="none" opacity=".8"/><g transform="translate(${x} ${y}) scale(${escala})" filter="url(#${p}sombra)"><path d="M0-40C27-40 34-17 28 3 22 22 9 34 0 39-9 34-22 22-28 3-34-17-27-40 0-40Z" fill="url(#${p}globo${tono})"/><path d="M-5 38h10l3 7H-8z" fill="url(#${p}globo${tono})"/><path d="M-17-22c3-8 9-11 15-11" stroke="#fff" stroke-width="5" stroke-linecap="round" fill="none" opacity=".75"/></g>`;

function gala(p) {
  const estrellas = Array.from({ length: 54 }, (_, i) => {
    const x = (i * 97 + 13) % 400;
    const y = (i * 53 + 7) % 170;
    return `<circle cx="${x}" cy="${y}" r="${0.6 + (i % 4) * 0.35}" fill="#fff" opacity="${0.35 + (i % 5) * 0.13}"/>`;
  }).join("");
  const degradado = (id, a, b, c) =>
    `<radialGradient id="${p}${id}" cx=".34" cy=".26" r=".85"><stop stop-color="${a}"/><stop offset=".45" stop-color="${b}"/><stop offset="1" stop-color="${c}"/></radialGradient>`;
  return `<defs>${comunes(p)}
    <linearGradient id="${p}cielo" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#040b22"/><stop offset=".6" stop-color="#0f2c66"/><stop offset="1" stop-color="#1d5a9c"/></linearGradient>
    ${degradado("globo1", "#fff4cf", "#e7ae45", "#7c4b0c")}${degradado("globo2", "#9cc9ff", "#2465c4", "#0a1f55")}${degradado("globo3", "#c9fbf4", "#2aa5a0", "#0b4650")}
    <linearGradient id="${p}cajaA"><stop stop-color="#0d2a68"/><stop offset="1" stop-color="#2a63bd"/></linearGradient>
    <linearGradient id="${p}cajaB"><stop stop-color="#16408c"/><stop offset="1" stop-color="#081a45"/></linearGradient>
    <linearGradient id="${p}tapaA"><stop stop-color="#18408f"/><stop offset="1" stop-color="#3f7fdc"/></linearGradient>
    <linearGradient id="${p}tapaB"><stop stop-color="#2358ad"/><stop offset="1" stop-color="#0c2459"/></linearGradient></defs>
  <rect width="400" height="240" fill="url(#${p}cielo)"/>${estrellas}
  ${fuego(66, 62, 40, "#f3c25f")}${fuego(336, 54, 46, "#7fd8ff")}${fuego(284, 118, 22, "#ffd98a")}${fuego(112, 128, 20, "#8fe6d8")}
  <circle cx="200" cy="150" r="130" fill="url(#${p}halo)" opacity=".38"/>
  <path d="M0 214 46 196l34 12 40-22 44 20 36-14 38 14 46-22 38 20 36-12 42 18v36H0z" fill="#071737" opacity=".85"/>
  ${globo(p, 152, 74, 0.95, 2, 6)}${globo(p, 250, 78, 0.92, 3, -6)}${globo(p, 201, 56, 1.12, 1, 2)}
  <ellipse cx="200" cy="229" rx="92" ry="9" fill="#020716" opacity=".6"/>
  <g filter="url(#${p}sombra)">
    <path d="M134 164 200 180v52l-66-18z" fill="url(#${p}cajaA)"/><path d="M266 164 200 180v52l66-18z" fill="url(#${p}cajaB)"/>
    <path d="M160 170l14 3.5v51l-14-4z" fill="url(#${p}oro)"/><path d="M240 170l-14 3.5v51l14-4z" fill="url(#${p}oro)"/>
    <path d="M126 150 200 134l74 16-74 19z" fill="#3a78d3"/><path d="M126 150l74 19v16l-74-19z" fill="url(#${p}tapaA)"/><path d="M274 150l-74 19v16l74-19z" fill="url(#${p}tapaB)"/>
    <path d="M155 144l15-3.5 74 17-15 4zM245 144l-15-3.5-74 17 15 4z" fill="url(#${p}oro)"/><path d="M156 157.5l15 4v16l-15-4zM244 157.5l-15 4v16l15-4z" fill="url(#${p}oro)"/>
    <path d="M200 150c-14-26-46-28-46-11 0 13 28 15 46 11ZM200 150c14-26 46-28 46-11 0 13-28 15-46 11Z" fill="url(#${p}oro)" stroke="#8a5a12" stroke-width="1"/>
    <path d="M196 147c-10-13-26-16-31-9 4 7 19 10 31 9ZM204 147c10-13 26-16 31-9-4 7-19 10-31 9Z" fill="#7a4c0c" opacity=".65"/><ellipse cx="200" cy="149" rx="9" ry="7.5" fill="url(#${p}oro)" stroke="#8a5a12"/>
  </g>`;
}

// "prefijo" evita que dos dibujos en la misma página compartan degradados.
export function ilustracion(diseno, prefijo) {
  return `<svg viewBox="0 0 400 240" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">${diseno === "man" ? gala(prefijo) : jardin(prefijo)}</svg>`;
}
