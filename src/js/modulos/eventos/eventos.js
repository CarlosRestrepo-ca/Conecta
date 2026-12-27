// Eventos universitarios y recordatorios.
import { $ } from "../../nucleo/dom.js";
import {
  addDoc,
  collection,
  db,
  deleteDoc,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
} from "../../nucleo/supabase/index.js";
import { appendEmpty, communityState, escapeText } from "../comunidad/comun.js";

const reminderTimers = new Map();
let reminderAudioContext = null;
function playReminderSound() {
  try {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;
    reminderAudioContext ||= new AudioContextClass();
    const context = reminderAudioContext;
    if (context.state === "suspended") context.resume();
    [660, 880, 660].forEach((frequency, index) => {
      const startAt = context.currentTime + index * 0.22;
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = "sine";
      oscillator.frequency.setValueAtTime(frequency, startAt);
      gain.gain.setValueAtTime(0.0001, startAt);
      gain.gain.exponentialRampToValueAtTime(0.18, startAt + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, startAt + 0.18);
      oscillator.connect(gain).connect(context.destination);
      oscillator.start(startAt);
      oscillator.stop(startAt + 0.19);
    });
  } catch (error) {
    console.warn("No se pudo reproducir el sonido del recordatorio:", error);
  }
}

// Consulta próximos eventos y crea sus controles de recordatorio y eliminación según la autoría.
export async function loadEvents() {
  const list = $("eventsList");
  if (!communityState.activeUser || !list) return;
  list.replaceChildren();
  try {
    const snap = await getDocs(
      query(collection(db, "campusEvents"), orderBy("startsAt", "desc"), limit(200)),
    );
    // Llegan del más lejano al más antiguo: así los eventos pasados no ocupan el sitio de los próximos.
    const upcoming = snap.docs
      .map((item) => ({ id: item.id, ...item.data() }))
      .filter((item) => item.startsAt?.toMillis?.() > Date.now())
      .reverse();
    if (!upcoming.length) return appendEmpty(list, "No hay próximos eventos.");
    upcoming.forEach((item) => {
      const card = document.createElement("article");
      card.className = "campus-list-item";
      const title = document.createElement("strong");
      title.textContent = item.title || "Evento";
      const description = document.createElement("p");
      description.textContent = item.description || "";
      const date = document.createElement("small");
      date.textContent = new Date(item.startsAt.toMillis()).toLocaleString();
      const reminder = document.createElement("button");
      reminder.type = "button";
      reminder.textContent = reminderTimers.has(item.id)
        ? "Recordatorio activado"
        : "Recordarme 30 min antes";
      reminder.onclick = async () => {
        const reminderAt = item.startsAt.toMillis() - 30 * 60 * 1000;
        if (reminderAt <= Date.now()) return alert("El recordatorio de este evento ya pasó.");
        try {
          const AudioContextClass = window.AudioContext || window.webkitAudioContext;
          if (AudioContextClass) {
            reminderAudioContext ||= new AudioContextClass();
            if (reminderAudioContext.state === "suspended") await reminderAudioContext.resume();
          }
        } catch (error) {
          console.warn("No se pudo preparar el sonido del recordatorio:", error);
        }
        if ("Notification" in window && Notification.permission === "default")
          await Notification.requestPermission();
        const oldTimer = reminderTimers.get(item.id);
        if (oldTimer) clearTimeout(oldTimer);
        const delay = reminderAt - Date.now();
        if (delay <= 2147483647) {
          const timer = setTimeout(() => {
            if (document.visibilityState === "visible") playReminderSound();
            else if ("Notification" in window && Notification.permission === "granted") {
              new Notification("Recordatorio universitario", { body: item.title });
            }
            reminderTimers.delete(item.id);
            reminder.textContent = "Recordarme 30 min antes";
          }, delay);
          reminderTimers.set(item.id, timer);
          reminder.textContent = "Recordatorio activado";
        } else
          alert(
            "El evento está muy lejos para programar un recordatorio local. Vuelve a activarlo más cerca de la fecha.",
          );
      };
      card.append(title, description, date, reminder);
      if (item.createdBy === communityState.activeUser.uid) {
        const removeEvent = document.createElement("button");
        removeEvent.type = "button";
        removeEvent.className = "danger-action";
        removeEvent.textContent = "Eliminar";
        removeEvent.setAttribute("aria-label", `Eliminar evento ${item.title || "Evento"}`);
        removeEvent.onclick = async () => {
          if (!confirm(`¿Eliminar el evento “${item.title || "Evento"}”?`)) return;
          removeEvent.disabled = true;
          try {
            const timer = reminderTimers.get(item.id);
            if (timer) clearTimeout(timer);
            reminderTimers.delete(item.id);
            await deleteDoc(doc(db, "campusEvents", item.id));
            await loadEvents();
          } catch (error) {
            removeEvent.disabled = false;
            alert(`No se pudo eliminar el evento: ${error.message}`);
          }
        };
        card.appendChild(removeEvent);
      }
      list.appendChild(card);
    });
  } catch (error) {
    appendEmpty(list, `No se pudieron cargar eventos: ${error.message}`);
  }
}

export function iniciarEventos() {
  $("eventForm")?.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!communityState.activeUser) return;
    const title = escapeText($("eventTitle").value);
    const date = new Date($("eventDate").value);
    if (!title || !Number.isFinite(date.getTime()) || date.getTime() <= Date.now())
      return alert("Elige una fecha futura válida.");
    try {
      await addDoc(collection(db, "campusEvents"), {
        title,
        description: escapeText($("eventDescription").value),
        createdBy: communityState.activeUser.uid,
        startsAt: date,
        createdAt: serverTimestamp(),
      });
      event.target.reset();
      loadEvents();
    } catch (error) {
      alert(`No se pudo programar el evento: ${error.message}`);
    }
  });
}
