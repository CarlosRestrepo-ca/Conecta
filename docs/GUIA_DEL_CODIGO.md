# Guía comentada del código de CONECTA

Este documento sirve como mapa para recorrer el proyecto. Se añadieron comentarios descriptivos al inicio de los archivos fuente y se conservaron los comentarios que ya explicaban partes concretas. Los comentarios se enfocan en bloques y responsabilidades para que el código siga siendo legible, en lugar de repetir lo evidente en cada línea.

## Archivos principales

- **`index.html`**: estructura de las pantallas, formularios, botones, ventanas emergentes y áreas donde JavaScript inserta contenido. También contiene algunos estilos en línea asociados a componentes concretos.
- **`script.js`**: controlador principal. Coordina la sesión, navegación, usuarios, perfiles, publicaciones, comentarios, reacciones, mensajes, notificaciones y ajustes. También contiene funciones de idioma y asistencia documental.
- **`campus-features.js`**: funciones de vida universitaria: historias y su visor, grupos y chat grupal, eventos y recordatorios, encuestas integradas, reportes/bloqueos e indicador de escritura.
- **`polls.js`**: creación y presentación de encuestas, validación de opciones, registro seguro de un voto por cuenta, actualización en tiempo real y estadísticas para quien publicó.
- **`story-composer-ui.js`**: interacción visual del compositor de historias, validación y vista previa de archivos, selección de fondo, accesibilidad y agrupación de historias por autor.
- **`birthday-widget.js`**: localiza cumpleaños próximos entre las amistades y actualiza el widget del inicio.
- **`supabase-client.js`**: conexión con Supabase (cuentas, base de datos y tiempo real) y límite de intentos de acceso.
- **`media.js`**: valida y sube imágenes, videos y audios.
- **`config.js`**: datos públicos del proyecto; no se sube a GitHub (ver `config.example.js`).
- **`push-notifications.js`**: muestra avisos del sistema mientras CONECTA está abierta en segundo plano.
- **`pwa-install.js`**: registra el service worker cuando el contexto lo permite y muestra opciones para instalar la aplicación o activar notificaciones.
- **`sw.js`**: service worker; administra la caché de recursos estáticos, el uso básico sin conexión y la presentación/acción de notificaciones push.

## Hojas de estilo

- **`styles.css`**: reglas visuales base para estructura, formularios, publicaciones, perfiles, notificaciones, chat y temas.
- **`responsive-overrides.css`**: ajustes acumulados para tamaños de pantalla, paneles y componentes como historias, grupos, cumpleaños y galerías.
- **`desktop-search.css`**: distribución del buscador global en el encabezado de escritorio.
- **`campus-features.css`**: apariencia de las funciones universitarias y chats grupales.
- **`polls.css`**: formulario, tarjetas, resultados y gráficas de encuestas.

## Configuración y recursos

- **`manifest.json`**: metadatos de instalación PWA, como nombre, colores, orientación e iconos.
- **`icon.svg`**: icono vectorial de CONECTA.
- **`INFORME_UNIVERSITARIO.md`**: informe explicativo del proyecto; no es código ejecutable.

El archivo `manifest.json` usa formato JSON, que no admite comentarios: describe la experiencia instalable. Las cabeceras de seguridad se generan en `scripts/build.mjs`.

## Convención de comentarios

Los comentarios del código describen el propósito de los módulos, las secciones de interfaz y los bloques de comportamiento. Se mantienen breves y en español para facilitar la lectura sin repetir el significado evidente de cada instrucción. Los archivos JSON no admiten comentarios válidos; su configuración se explica en esta guía.

## Cómo recorrer el programa

1. Empieza por `index.html` para ubicar el elemento de interfaz y su identificador (`id`).
2. Busca ese identificador en el módulo JavaScript correspondiente para localizar sus eventos y comportamiento.
3. Busca las clases CSS del elemento en la hoja asociada para entender su apariencia y adaptación a pantallas.
4. Las operaciones de cuenta y datos dependen de Supabase; las cargas de medios y notificaciones también dependen de los servicios y permisos configurados.
