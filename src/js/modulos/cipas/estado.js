// Estado y límites de los grupos de CIPAS.

export const MIN_MEMBERS = 3;
export const MAX_MEMBERS = 5;
export const MAX_MESSAGE_LENGTH = 2000;
export const MAX_PHOTO_BYTES = 8 * 1024 * 1024; // tamaño original permitido de la foto
export const MAX_IMAGE_SIDE = 1280; // lado mayor tras comprimir
export const MAX_IMAGE_DATA_LENGTH = 900000; // el documento de Supabase admite ~1 MiB
export const MAX_AUDIO_SECONDS = 60;
export const MAX_AUDIO_BYTES = 600000;
export const cipasState = {
  me: null, // { uid }
  profile: null, // { name, career }
  cipas: [],
  unsubscribeCipas: null,
  careerUsers: null, // estudiantes de la misma carrera (caché por sesión)
  managingId: null, // CIPAS cuya gestión está abierta
  chatUnsubscribe: null,
  chatCipaId: null,
  chatId: null,
  openedFromMessages: false, // el chat se abrió desde "Mis CIPAS": al volver se regresa a Mensajes
  isTutor: false, // tutor verificado: solo ve CIPAS e integrantes
  viewingMembersId: null, // CIPAS cuya lista de integrantes está desplegada (vista de tutor)
  unsubscribeShortcuts: null, // CIPAS en los que el usuario es integrante (accesos en Mensajes)
  pendingImage: null, // { dataUrl } foto preparada para enviar
  recorder: null, // grabación de nota de voz en curso
};

export const searchValues = new Map();
export const ui = {}; // referencias a los elementos del chat
