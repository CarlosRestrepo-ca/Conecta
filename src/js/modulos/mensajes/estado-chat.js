// Estado del chat abierto, compartido por los módulos de mensajes.

// Paginación: el chat carga los últimos mensajes y permite pedir más antiguos.
export const CHAT_PAGE_SIZE = 50;

export const chatState = {
  unsubscribeMessages: null,
  chatWithUser: null, // Identificador de la persona con quien está abierto el chat.
  chatOpenGeneration: 0,
  chatImageData: null, // Datos temporales de la imagen elegida para el siguiente mensaje.
  filePicker: null, // Documento elegido para el siguiente mensaje.
  chatReadReceiptsDisabled: false,
  chatMessageLimit: CHAT_PAGE_SIZE,
  chatPagedFriendId: null,
};
