# Pasar CONECTA de Firebase a Supabase

Este programa copia las cuentas (con su contraseña) y los datos. **Firebase solo se lee**, no se cambia ni se borra nada allí.

## 1. Prepara los tres archivos

Crea la carpeta `migracion/claves` y pon dentro:

| Archivo | De dónde sale |
| --- | --- |
| `firebase.json` | Firebase → ⚙️ Configuración del proyecto → Cuentas de servicio → **Generar nueva clave privada**. Renombra el archivo descargado. |
| `parametros.txt` | Firebase → Authentication → Users → menú ⋮ → **Password hash parameters**. Copia todo el texto y pégalo aquí. |
| `supabase.env` | Dos líneas: `SUPABASE_URL=https://TU-PROYECTO.supabase.co` y `SUPABASE_SECRET_KEY=...` (Supabase → Project Settings → API Keys → clave secreta). |

Estos archivos dan control total de tus proyectos. No los compartas ni los pegues en un chat. Git los ignora, así que no se suben a GitHub.

## 2. Ejecuta, en este orden

En VS Code abre **Terminal → Nueva terminal** y escribe:

```
cd migracion
npm install
npm run ensayo
```

El ensayo muestra cuántas cuentas y datos hay, sin cambiar nada. Después pasa solo tu cuenta y prueba a entrar:

```
npm run mi-cuenta -- tu-correo@ejemplo.com
```

Si entras con tu contraseña de siempre, pasa todo lo demás:

```
npm run todo
```

## 3. Al terminar

1. Compara las cantidades que muestra el programa.
2. Borra la carpeta `migracion/claves`.
3. En Google Cloud, elimina la clave de la cuenta de servicio. En Supabase, elimina la clave secreta que creaste.
