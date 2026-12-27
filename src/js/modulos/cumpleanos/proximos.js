// Lista de las personas que cumplen años en los próximos tres días.
import { DEFAULT_AVATAR } from "../../nucleo/imagenes.js";
import { auth, getPeople, onAuthStateChanged, peopleBornOn } from "../../nucleo/supabase/index.js";
import { abrirFelicitacion } from "./cartas.js";

const DIAS_DE_AVISO = 3;
const widget = document.getElementById("birthdayWidget");
const texto = document.getElementById("birthdayWidgetText");
const lista = document.getElementById("birthdayList");
let ultimaCarga = 0;
let diaMostrado = "";

const esBisiesto = (anio) => new Date(Date.UTC(anio, 1, 29)).getUTCDate() === 29;

// Días que faltan para el próximo cumpleaños, sin depender del año de nacimiento. Null si la fecha no es válida.
export function proximoCumpleanos(fecha, hoy = new Date()) {
  const partes = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(fecha || "").trim());
  if (!partes) return null;
  const mes = Number(partes[2]) - 1;
  const dia = Number(partes[3]);
  const prueba = new Date(Date.UTC(2000, mes, dia));
  if (prueba.getUTCMonth() !== mes || prueba.getUTCDate() !== dia) return null;
  const inicio = Date.UTC(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
  const enAnio = (anio) => {
    // Quien nació un 29 de febrero celebra el 28 en los años que no son bisiestos.
    const diaReal = mes === 1 && dia === 29 && !esBisiesto(anio) ? 28 : dia;
    return Date.UTC(anio, mes, diaReal);
  };
  let cuando = enAnio(hoy.getFullYear());
  if (cuando < inicio) cuando = enAnio(hoy.getFullYear() + 1);
  return { dias: Math.round((cuando - inicio) / 86400000), fecha: new Date(cuando) };
}

// Hoy y los tres días siguientes, como "MM-DD". Con el 28 de febrero se incluye a quien nació un 29.
export function diasDeAviso(hoy = new Date()) {
  const dias = [];
  for (let i = 0; i <= DIAS_DE_AVISO; i++) {
    const fecha = new Date(Date.UTC(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() + i));
    const dia = fecha.toISOString().slice(5, 10);
    dias.push(dia);
    if (dia === "02-28" && !esBisiesto(fecha.getUTCFullYear())) dias.push("02-29");
  }
  return dias;
}

function cuentaAtras(dias) {
  if (dias === 0) return "¡Hoy!";
  return dias === 1 ? "mañana" : `en ${dias} días`;
}

function crearFila(persona) {
  const fila = document.createElement("li");
  const foto = document.createElement("img");
  foto.alt = "";
  foto.onerror = () => {
    foto.onerror = null;
    foto.src = DEFAULT_AVATAR;
  };
  foto.src = persona.foto || DEFAULT_AVATAR;

  const datos = document.createElement("div");
  const nombre = document.createElement("strong");
  nombre.textContent = persona.nombre;
  const cuando = document.createElement("span");
  cuando.className = "birthday-when";
  cuando.textContent = cuentaAtras(persona.dias);
  const fecha = document.createElement("span");
  fecha.textContent = persona.fecha.toLocaleDateString(
    document.documentElement.lang === "en" ? "en" : "es-CO",
    {
      day: "numeric",
      month: "long",
      timeZone: "UTC",
    },
  );
  datos.append(nombre, cuando, fecha);

  const boton = document.createElement("button");
  boton.type = "button";
  boton.textContent = "Felicitar";
  boton.setAttribute("aria-label", `Felicitar a ${persona.nombre}`);
  boton.addEventListener("click", () => abrirFelicitacion(persona.uid));
  fila.append(foto, datos, boton);
  return fila;
}

function mostrar(mensaje, personas = []) {
  texto.textContent = mensaje;
  lista.replaceChildren(...personas.map(crearFila));
  widget.classList.toggle("has-upcoming", personas.length > 0);
}

async function actualizar(user) {
  if (!widget) return;
  const carga = ++ultimaCarga;
  if (!user) return mostrar("Inicia sesión para ver los próximos cumpleaños.");
  diaMostrado = new Date().toDateString();
  try {
    // La base de datos solo entrega las fechas que cada persona permite ver.
    const usuarios = await getPeople([user.uid, ...(await peopleBornOn(diasDeAviso()))]);
    if (carga !== ultimaCarga) return;
    const bloqueados = new Set(usuarios.get(user.uid)?.data().blockedUsers || []);
    const personas = [...usuarios.values()]
      .filter((item) => item.id !== user.uid && !bloqueados.has(item.id))
      .map((item) => {
        const data = item.data();
        if (data.blockedUsers?.includes(user.uid)) return null;
        const proximo = proximoCumpleanos(data.profile?.birthDate);
        if (!proximo || proximo.dias > DIAS_DE_AVISO) return null;
        const nombre = data.profile?.name?.trim() || data.username || "Usuario";
        return { uid: item.id, nombre, foto: data.profile?.photo, ...proximo };
      })
      .filter(Boolean)
      .sort((a, b) => a.dias - b.dias || a.nombre.localeCompare(b.nombre));
    mostrar(personas.length ? "" : "No hay cumpleaños en los próximos 3 días.", personas);
  } catch (error) {
    console.warn("No se pudieron cargar los próximos cumpleaños:", error);
    if (carga === ultimaCarga) mostrar("No se pudieron cargar los próximos cumpleaños.");
  }
}

// En pantallas pequeñas la barra lateral no se ve: la lista pasa debajo de las historias.
function ubicar(escritorio) {
  if (escritorio) document.getElementById("homeSidebar")?.append(widget);
  else document.getElementById("storiesTraySection")?.after(widget);
}

export function iniciarProximos() {
  if (!widget) return;
  const pantalla = window.matchMedia("(min-width: 1000px)");
  ubicar(pantalla.matches);
  pantalla.addEventListener("change", (event) => ubicar(event.matches));
  onAuthStateChanged(auth, actualizar);
  document.getElementById("btnHome")?.addEventListener("click", () => {
    if (auth.currentUser) setTimeout(() => actualizar(auth.currentUser), 150);
  });
  // Si la aplicación quedó abierta de un día para otro, la cuenta se pone al día al volver.
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && auth.currentUser && diaMostrado !== new Date().toDateString())
      actualizar(auth.currentUser);
  });
}
