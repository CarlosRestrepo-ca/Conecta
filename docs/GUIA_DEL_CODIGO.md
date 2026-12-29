# Guía del código de CONECTA

## La idea

Cada funcionalidad vive en su propia carpeta y cada archivo hace una sola cosa. Si quieres cambiar los comentarios, vas a `modulos/comentarios`; si quieres cambiar el chat, a `modulos/mensajes`.

```
src/
  index.html          Estructura de la página
  config.js           Datos públicos del proyecto (no se sube a GitHub)
  sw.js               Uso sin conexión y avisos
  js/
    main.js           Pone en marcha cada módulo, en orden
    arranque/         Pantalla de carga y datos sin conexión
    nucleo/           Base que usan todos: Supabase, sesión, archivos, textos
    interfaz/         Navegación, tema, sonido, visor de imágenes
    idioma/           Español e inglés
    modulos/          Una carpeta por funcionalidad
  css/
    index.css         Orden de carga de los estilos
    base/             Estilos generales
    adaptable/        Ajustes por tamaño de pantalla
    comunidad/        Vida universitaria y perfiles
    modulos/          Una carpeta por funcionalidad
```

## Reglas para mantenerlo ordenado

1. **Importar un archivo no ejecuta nada.** Lo que debe ocurrir al abrir la app va dentro de una función `iniciar…()` que llama `main.js`.
2. **La primera línea explica para qué sirve el archivo.**
3. **Todo lo de Supabase se importa desde `nucleo/supabase/index.js`.** Ningún otro archivo se conecta por su cuenta.
4. **Los datos que cambian y comparten varios archivos van en un objeto de estado**, como `chatState` o `cipasState`.
5. **Ningún archivo de JavaScript pasa de 600 líneas.** `npm run check` lo comprueba.
6. **Un estilo nuevo se añade también en `css/index.css`.** El orden importa: gana el que está más abajo.

## Cómo añadir una funcionalidad

Ejemplo: una sección de favoritos.

1. Crea `src/js/modulos/favoritos/favoritos.js`:

   ```js
   // Publicaciones guardadas como favoritas.
   import { auth, db, collection, addDoc } from "../../nucleo/supabase/index.js";

   export function iniciarFavoritos() {
     // Conecta aquí los botones.
   }
   ```

2. En `src/js/main.js`, impórtala y llama a `iniciarFavoritos();`.
3. Crea `src/css/modulos/favoritos/favoritos.css` y añádelo a `css/index.css`.
4. Si guarda datos en una tabla nueva, crea una migración en `supabase/migrations/` con sus permisos y registra la tabla en `nucleo/supabase/referencias.js` y en la función `fs_commit`.

## Antes de subir cambios

| Comando | Qué hace |
| --- | --- |
| `npm run format` | Da el mismo formato a todo el código |
| `npm run lint` | Encuentra errores y código que no se usa |
| `npm run check` | Busca claves expuestas y revisa la organización |
| `npm run build` | Genera la versión para publicar |

GitHub ejecuta estas comprobaciones en cada cambio.

## Qué hace cada archivo

### Arranque · `js/arranque/`

| Archivo | Para qué sirve |
| --- | --- |
| `carga.js` | Pantalla de carga: avanza sin esperar al resto de la aplicación. |
| `sin-conexion.js` | Guarda datos en el dispositivo y una cola de acciones para usar CONECTA sin conexión. |

### Idioma · `js/idioma/`

| Archivo | Para qué sirve |
| --- | --- |
| `dialogos.js` | Traduce los avisos del navegador (alert, confirm y prompt). |
| `traducciones-social.js` | Traducciones de publicaciones, historias y perfiles. |
| `traducciones.js` | Diccionario español–inglés de la interfaz. |
| `traductor.js` | Aplica el idioma elegido a la página, también al contenido nuevo. |

### Interfaz general · `js/interfaz/`

| Archivo | Para qué sirve |
| --- | --- |
| `conexion.js` | Indica si el dispositivo tiene conexión. |
| `deslizar-secciones.js` | Cambio de sección con la rueda o el desplazamiento lateral. |
| `iconos.js` | Iconos de línea que comparten publicaciones, historias y perfiles. |
| `instalar-app.js` | Instalación como aplicación (PWA) y registro del service worker. |
| `logo.js` | Logo principal y su contador de avisos. |
| `navegacion.js` | Cambio entre secciones y barra de navegación. |
| `sonido.js` | Sonido de las notificaciones. |
| `tema.js` | Tema claro y oscuro. |
| `visor-imagenes.js` | Visor de imágenes a pantalla completa. |

### Entrada · `js/`

| Archivo | Para qué sirve |
| --- | --- |
| `main.js` | Punto de entrada de CONECTA. |

### Ajustes · `js/modulos/ajustes/`

| Archivo | Para qué sirve |
| --- | --- |
| `detalle.js` | Ventana donde se muestra cada ajuste. |
| `enlaces.js` | Invitar amistades y accesos a los portales académicos. |
| `estado-activo.js` | Mostrar u ocultar que estás en línea. |
| `idioma.js` | Selección del idioma. |
| `manual-ayuda.js` | Contenido interactivo del manual de uso. |
| `manual.js` | Abre y cierra el manual de uso. |
| `menu.js` | Menú de ajustes y conexión de cada botón con su panel. |
| `politicas.js` | Políticas de privacidad en español e inglés. |
| `privacidad.js` | Quién puede ver el cumpleaños, el estado civil y el correo. |
| `resumen.js` | Datos reales que muestran el menú de ajustes y la ventana de Configuración. |

### Amigos · `js/modulos/amigos/`

| Archivo | Para qué sirve |
| --- | --- |
| `lista.js` | Sección de usuarios con búsqueda y estado de amistad. |
| `solicitudes.js` | Enviar, cancelar y aceptar solicitudes, y eliminar amistades. |
| `sugerencias.js` | Sugerencias de amistad. |

### Asistente · `js/modulos/asistente/`

| Archivo | Para qué sirve |
| --- | --- |
| `asistente.js` | Asistente para consultar documentos (requiere el servicio /api/assistant). |

### Buscador · `js/modulos/buscador/`

| Archivo | Para qué sirve |
| --- | --- |
| `buscador.js` | Buscador general de personas y publicaciones. |

### Cipas · `js/modulos/cipas/`

| Archivo | Para qué sirve |
| --- | --- |
| `accesos.js` | Accesos directos a los chats de mis grupos. |
| `acciones.js` | Crear, unirse, aceptar, abandonar y eliminar grupos. |
| `chat-audio.js` | Notas de voz del chat. |
| `chat-fotos.js` | Fotos del chat: compresión y vista previa. |
| `chat.js` | Chat de cada grupo de CIPAS. |
| `comun.js` | Ayudas de interfaz para los grupos de CIPAS. |
| `datos.js` | Consultas y cambios de los grupos de CIPAS en la base de datos. |
| `estado.js` | Estado y límites de los grupos de CIPAS. |
| `lista.js` | Tarjetas de cada grupo, integrantes y gestión. |
| `panel.js` | Abre, cierra y pone en marcha la sección de CIPAS. |
| `ventana.js` | Ventana flotante de CIPAS. |

### Comentarios · `js/modulos/comentarios/`

| Archivo | Para qué sirve |
| --- | --- |
| `comentarios.js` | Comentarios con menciones, respuestas y eliminación. |

### Comunidad · `js/modulos/comunidad/`

| Archivo | Para qué sirve |
| --- | --- |
| `comun.js` | Funciones y estado que comparten historias, grupos, eventos y moderación. |
| `panel.js` | Panel de vida universitaria y su puesta en marcha al iniciar sesión. |

### Cuenta · `js/modulos/cuenta/`

| Archivo | Para qué sirve |
| --- | --- |
| `acceso.js` | Formulario de inicio de sesión y cuenta atrás tras varios intentos. |
| `cerrar-sesion.js` | Botón de cerrar sesión. |
| `pantalla-acceso.js` | Muestra y oculta la pantalla de acceso. |
| `recuperar-contrasena.js` | Solicita el correo para restablecer la contraseña. |
| `registro.js` | Formulario para crear una cuenta. |
| `sesion.js` | Prepara la aplicación al entrar o salir de la cuenta y actualiza el estado en línea. |
| `tarjeta-acceso.js` | Tarjeta 3D que gira entre iniciar sesión y registrarse. |
| `terminos-texto.js` | Texto de los términos en español e inglés. |
| `terminos.js` | Ventana y aceptación de los términos y condiciones. |
| `ver-contrasena.js` | Botones para mostrar u ocultar la contraseña. |

### Cumpleanos · `js/modulos/cumpleanos/`

| Archivo | Para qué sirve |
| --- | --- |
| `cartas.js` | Cartas de felicitación: elegir diseño, escribir, enviar y abrir la carta recibida. |
| `ilustraciones.js` | Dibujos de las cartas: jardín para mujer y noche de gala para hombre. |
| `proximos.js` | Lista de las personas que cumplen años en los próximos tres días. |

### Encuestas · `js/modulos/encuestas/`

| Archivo | Para qué sirve |
| --- | --- |
| `en-publicacion.js` | Encuesta incluida dentro de una publicación. |
| `encuestas.js` | Crear, votar y analizar encuestas. |

### Eventos · `js/modulos/eventos/`

| Archivo | Para qué sirve |
| --- | --- |
| `eventos.js` | Eventos universitarios y recordatorios. |

### Grupos · `js/modulos/grupos/`

| Archivo | Para qué sirve |
| --- | --- |
| `adjuntos.js` | Documentos PDF y Word de todos los chats: subir, descargar y borrar. |
| `chat.js` | Chat grupal con archivos, audios y mensajes privados al tutor. |
| `enlaces.js` | Enlaces multicolor y su vista previa en todos los chats. |
| `lista.js` | Lista de grupos, integrantes y creación de grupos. |
| `menu-mensaje.js` | Menú de un mensaje en todos los chats: copiar o eliminar. |
| `personas.js` | Personas disponibles, tutores y color de cada integrante. |

### Historias · `js/modulos/historias/`

| Archivo | Para qué sirve |
| --- | --- |
| `agrupacion.js` | Agrupa por persona las historias de la bandeja. |
| `editor.js` | Editor de historias: vista previa, fondo y validaciones. |
| `fondo-texto.js` | Guarda y muestra el color de fondo de las historias de texto. |
| `historias.js` | Carga las historias activas y las mantiene al día. |
| `menu-editor.js` | Menú para elegir el tipo de historia. |
| `navegacion-visor.js` | Controles para pasar entre las historias de una misma persona. |
| `publicar.js` | Publica una historia de texto, foto o video. |
| `tarjeta-historia.js` | Lee autor, fecha y contenido de cada tarjeta de historia y arma su miniatura. |
| `visor.js` | Visor de historias, vistas y avance automático. |

### Mensajes · `js/modulos/mensajes/`

| Archivo | Para qué sirve |
| --- | --- |
| `burbuja.js` | Burbuja de un mensaje: texto, imagen, nota de voz y acciones. |
| `chat.js` | Abre una conversación y muestra sus mensajes en tiempo real. |
| `conversaciones.js` | Lista de conversaciones con vista previa y mensajes sin leer. |
| `enviar.js` | Envía mensajes e imágenes y marca los recibidos como leídos. |
| `escribiendo.js` | Indicador de "Escribiendo…". |
| `estado-chat.js` | Estado del chat abierto, compartido por los módulos de mensajes. |
| `grabadora.js` | Graba y envía notas de voz. |
| `no-leidos.js` | Contador general de mensajes sin leer. |
| `opciones-chat.js` | Menú del chat (°°°): lo compartido, el fondo, confirmaciones de lectura y borrar mensajes. |
| `panel-chat.js` | Panel que se abre dentro del chat. |
| `compartidos.js` | Archivos, enlaces e imágenes compartidos en un chat. |
| `fondo-chat.js` | Colores y figuras de fondo del chat; los colores están en `css/modulos/mensajes/fondo-chat.css`. |
| `personas-en-linea.js` | Botón flotante con las personas en línea. |

### Moderacion · `js/modulos/moderacion/`

| Archivo | Para qué sirve |
| --- | --- |
| `moderacion.js` | Reportar y bloquear personas. |
| `reportes.js` | Panel de la cuenta administradora con los reportes de personas y publicaciones. |

### Notificaciones · `js/modulos/notificaciones/`

| Archivo | Para qué sirve |
| --- | --- |
| `almacen.js` | Guarda qué notificaciones ya se leyeron, en el dispositivo y en la cuenta. |
| `avisos-sistema.js` | Muestra avisos del sistema con CONECTA en segundo plano. |
| `notificaciones.js` | Reúne y muestra las notificaciones. |
| `permiso.js` | Pide permiso para mostrar avisos del sistema. |
| `tiempo-real.js` | Actualiza las notificaciones cuando ocurre algo nuevo. |

### Perfil · `js/modulos/perfil/`

| Archivo | Para qué sirve |
| --- | --- |
| `boton-amistad.js` | Botones de mensaje y amistad en el perfil público. |
| `frase.js` | Frase personal del perfil. |
| `insignias.js` | Nombre visible e insignia de cuenta verificada. |
| `mi-perfil.js` | Formulario para editar el perfil propio. |
| `perfil-publico.js` | Perfil de otra persona con sus publicaciones. |
| `tutores.js` | Insignia de tutor y panel de administración para verificarlos. |

### Publicaciones · `js/modulos/publicaciones/`

| Archivo | Para qué sirve |
| --- | --- |
| `crear.js` | Compositor de publicaciones: texto, imágenes y video. |
| `efectos-reaccion.js` | Animación y sonido al reaccionar. |
| `enlace-directo.js` | Abre una publicación desde un enlace compartido o una notificación. |
| `feed.js` | Lista de publicaciones en tiempo real con paginación. |
| `opciones.js` | Menú de una publicación (°°°): copiar enlace, editar, eliminar o reportar. |
| `partes.js` | Partes de una publicación: compartir, fecha, texto, video e imágenes. |
| `publicacion.js` | Arma una publicación completa a partir de sus partes. |
| `reportar.js` | Ventana para reportar una publicación. |
| `reacciones.js` | Botones de reaccionar, comentar y compartir, y quién reaccionó. |

### Núcleo · `js/nucleo/`

| Archivo | Para qué sirve |
| --- | --- |
| `archivos.js` | Valida y sube imágenes, videos y audios. |
| `avatar.js` | Foto circular de una persona, o sus iniciales. |
| `dom.js` | Ayudas para trabajar con los elementos de la página. |
| `elementos.js` | Elementos de la página que usan varios módulos. |
| `estado.js` | Estado compartido de la sesión y registro de escuchas en tiempo real por vista. |
| `fechas.js` | Fechas cortas: "Hace 5 min", "Ayer" o "2 de octubre". |
| `imagenes.js` | Imágenes por defecto y carga segura con reemplazo. |
| `usuarios.js` | Consulta el nombre visible de una persona. |
| `utilidades.js` | Funciones de texto y fechas sin estado, reutilizables en cualquier módulo. |

### Conexión con Supabase · `js/nucleo/supabase/`

| Archivo | Para qué sirve |
| --- | --- |
| `cache-usuarios.js` | Guarda por unos segundos las personas consultadas y los datos privados que se pueden ver. |
| `canal.js` | Mantiene una sola conexión en vivo, con cupo limitado y pausas si no hay lugar. |
| `cliente.js` | Crea la conexión con Supabase usando los datos de config.js. |
| `cuentas.js` | Registro, inicio y cierre de sesión, y recuperación de contraseña. |
| `errores.js` | Convierte los errores de la base de datos en mensajes claros para las personas. |
| `escrituras.js` | Crea, actualiza y elimina datos, también en lote y en transacción. |
| `index.js` | Todo lo que la aplicación necesita de Supabase se importa desde aquí. |
| `lecturas.js` | Lee documentos y consultas de la base de datos. |
| `limite-acceso.js` | Límite de acceso: 5 intentos fallidos y 30 segundos de espera. |
| `nueva-contrasena.js` | Ventana para elegir una contraseña nueva al volver desde el correo. |
| `personas.js` | Busca y consulta personas sin descargar la lista completa. |
| `plan-en-vivo.js` | Decide qué cambios necesita recibir cada persona. |
| `puesta-al-dia.js` | Descarga solo lo que cambió cuando no hay conexión en vivo. |
| `referencias.js` | Construye referencias a tablas, documentos y consultas (collection, doc, query, where…). |
| `sesion.js` | Mantiene la sesión actual y avisa cuando alguien entra o sale. |
| `tiempo-real.js` | Avisa a las vistas cuando cambian los datos (onSnapshot). |
| `valores.js` | Fechas y operaciones especiales: hora del servidor, incrementos y listas. |

## Imágenes

El logo, los iconos y los fondos están en `src/img`. Para cambiar uno, reemplaza el archivo y conserva su nombre. Las fotos de los usuarios no van aquí: se guardan en Cloudinary.
