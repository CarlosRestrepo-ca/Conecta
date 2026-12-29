# CONECTA

Red social académica para la comunidad de la Universidad de Cartagena: publicaciones, historias, chats, grupos, CIPAS, encuestas y eventos.

**Tecnología:** HTML, CSS y JavaScript · Supabase (cuentas, Postgres y tiempo real) · Cloudinary (imágenes, videos y audios) · aplicación instalable (PWA).

## Estructura

| Carpeta | Contenido |
| --- | --- |
| `src/js/` | Código, con una carpeta por funcionalidad |
| `src/css/` | Estilos |
| `supabase/migrations/` | Tablas, permisos y protecciones de la base de datos |
| `supabase/tests/` | Pruebas de permisos |
| `scripts/` | Compilación y comprobaciones |
| `docs/` | Guía del código e informe académico |

Para saber dónde está cada cosa y cómo añadir funciones, lee la [guía del código](docs/GUIA_DEL_CODIGO.md).

## Probarla en tu computador

Necesitas Node.js 20.12 o superior.

1. `npm ci`
2. Copia `.env.example` como `.env` y escribe los datos de tu proyecto.
3. `npm run build`
4. `npm run preview`

Para abrir `src/` sin compilar, copia `src/config.example.js` como `src/config.js`.

## Publicarla en GitHub Pages

1. En **Settings → Secrets and variables → Actions**, crea estos secretos: `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `CLOUDINARY_CLOUD` y `CLOUDINARY_PRESET`.
2. En **Settings → Pages → Source**, elige **GitHub Actions**.
3. En **Actions → Publicar**, pulsa **Run workflow**.

## Base de datos nueva

Aplica los archivos de `supabase/migrations/` en orden y añade tu cuenta de administración desde el editor SQL:

```sql
insert into private.app_admins values ('tu-correo@ejemplo.com');
```

## Seguridad

Las protecciones y la forma de avisar de un fallo están en [SECURITY.md](SECURITY.md).

## Licencia

Apache 2.0. Ver [LICENSE](LICENSE).

## Avisos push

Los avisos llegan aunque CONECTA esté cerrada. La base de datos detecta cada novedad (`supabase/migrations/20261226000500_avisos_push.sql`) y llama a la función `supabase/functions/enviar-avisos`, que los envía cifrados a cada dispositivo. Las claves se crean solas en el servidor.

Para activarlos en un proyecto nuevo: despliega la función con `supabase functions deploy enviar-avisos --no-verify-jwt` y guarda su dirección con la línea `update private.push_config…` que aparece al principio de la migración.

## Archivos y enlaces en los chats

Los PDF y Word (máximo 10 MB) se guardan en el almacén privado `archivos-chats`, que crea `supabase/migrations/20261229000100_archivos_en_chats.sql`. La vista previa de los enlaces la prepara la función `supabase/functions/vista-previa`; en un proyecto nuevo se despliega con `supabase functions deploy vista-previa --no-verify-jwt` (la función comprueba la sesión por su cuenta).
