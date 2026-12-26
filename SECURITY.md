# Seguridad de CONECTA

## Avisar de un fallo

No abras un issue público. Usa **Security → Report a vulnerability** en este repositorio.

## Protecciones

- **Acceso:** 5 intentos por cuenta y 30 segundos de espera. La base de datos lleva la cuenta, así que cambiar de navegador no lo evita. El mensaje no revela si el correo existe.
- **Permisos por fila (RLS):** cada tabla define quién lee y quién escribe. Un chat solo lo ven sus dos integrantes.
- **Datos personales:** el correo, el cumpleaños y el estado civil que no son públicos se guardan aparte, y la base solo los entrega a quien puede verlos.
- **Suplantación:** la base de datos pone el nombre del autor. Los nombres con insignia están reservados.
- **Abuso:** límites de publicaciones, comentarios y mensajes por minuto, y tamaño máximo por registro.
- **Registro:** solo correos `@unicartagena.edu.co`.
- **Navegador:** política CSP que solo permite scripts propios, y archivos validados por tipo y tamaño antes de subirlos.
- **Repositorio:** cada cambio se revisa en busca de claves y pasa las pruebas de permisos.

## Límites conocidos

- La clave `publishable` de Supabase y el preset de Cloudinary son públicos por diseño: no se guardan en el repositorio, pero el navegador de cada visitante los recibe. La protección real está en los permisos de la base de datos y en las restricciones del preset.
- El bloqueo de 5 intentos se aplica en la aplicación. Quien llame directamente a la API de cuentas de Supabase queda sujeto a los límites por IP de Supabase; para cerrarlo también, activa CAPTCHA en **Authentication → Attack Protection** e intégralo en el formulario.
- La clave `service_role` nunca debe estar en este repositorio ni en el navegador.
