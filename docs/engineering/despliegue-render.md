# Despliegue gratuito en Render

FinanzasSmart se publica como **un servicio Docker**: la API NestJS sirve también los archivos estáticos de React desde el mismo origen. PostgreSQL se aloja en Neon y los correos salen por la API HTTPS de Brevo. Este procedimiento no requiere Docker local ni Kubernetes.

## Arquitectura

```text
Navegador ── HTTPS ── Render: NestJS + web/dist
                          ├── /api/* ── API
                          └── resto ─── SPA de React
                               │
                               ├── TLS ── Neon (Postgres)
                               └── HTTPS ── Brevo (correo transaccional)
```

La aplicación y la API comparten origen, por lo que la cookie `fs_refresh` conserva `SameSite=Strict`. En el modo de despliegue la API usa el prefijo `/api` y la cookie usa `Path=/api/auth`. En el entorno local no se activa `SERVE_WEB`: Compose continúa usando Nginx y la API sin prefijo.

`TRUST_PROXY` vale `0` de forma predeterminada en desarrollo y pruebas. Compose lo establece en `1` porque la API local está detrás de Nginx; Render también usa `1` para su proxy HTTPS.

## 1. Crear la base en Neon

1. Crea una cuenta/proyecto gratuito en [Neon](https://neon.tech/), en la región **AWS us-east-2 (Ohio)** para acercarlo a Render Ohio.
2. Crea una base y un rol de aplicación con una contraseña robusta.
3. Copia la URL de conexión PostgreSQL proporcionada por Neon y confirma que incluya `?sslmode=require`. Esa URL se guardará como `DATABASE_URL` en Render, no en el repositorio.
4. No ejecutes manualmente las migraciones: el contenedor las aplica al arrancar. Se serializan con un PostgreSQL advisory lock para que dos arranques concurrentes no intenten aplicar la misma migración.

El pool valida certificados TLS, permite como máximo cinco conexiones y usa un timeout de conexión de 15 segundos. Si obtener la primera conexión falla (por ejemplo, al despertar la base suspendida), prueba una vez más. No reintenta consultas ni transacciones que podrían modificar datos.

## 2. Configurar Brevo

1. Crea una cuenta en [Brevo](https://www.brevo.com/) y verifica el dominio/remitente que usarás.
2. Genera una API key con permisos para enviar correo transaccional.
3. En Render proporciona la key como `BREVO_API_KEY`; no la incluyas en archivos, código, commits o logs.
4. Configura `MAIL_FROM_EMAIL` con el correo verificado y `MAIL_FROM_NAME` con el nombre que verá la persona destinataria.

El servicio usa `POST https://api.brevo.com/v3/smtp/email`, con un timeout HTTP. Render bloquea las salidas SMTP en los puertos 25, 465 y 587; por eso el despliegue usa Brevo por HTTPS. La implementación conserva las plantillas en español para verificación e invitaciones familiares.

## 3. Crear el servicio de Render

1. Sube la rama de despliegue a GitHub.
2. En Render selecciona **New → Blueprint**, conecta el repositorio y confirma la rama `azu/dev`. La rama se configura en `render.yaml` y se puede cambiar ahí.
3. Render detectará el Blueprint y creará el web service gratuito `finanzasmart` usando `Dockerfile.render`.
4. Completa los valores marcados como **Secret Files / Environment variables** cuando Render los solicite:

| Variable | De dónde obtenerla |
|---|---|
| `DATABASE_URL` | URL PostgreSQL del proyecto Neon, incluyendo `sslmode=require` |
| `JWT_SECRET` | Secreto aleatorio de al menos 32 caracteres; puedes generar uno localmente con `openssl rand -hex 32` |
| `CODE_PEPPER` | Valor aleatorio independiente, por ejemplo `openssl rand -hex 32` |
| `BREVO_API_KEY` | API key transaccional generada en Brevo |
| `MAIL_FROM_EMAIL` | Remitente verificado en Brevo |
| `MAIL_FROM_NAME` | Nombre mostrado como remitente |
| `WEB_BASE_URL` | URL pública HTTPS del servicio Render, por ejemplo `https://finanzasmart.onrender.com` |
| `GEMINI_API_KEY` | Opcional. Clave de Google AI Studio para los consejos de ahorro con IA; sin ella se muestran consejos por reglas. El modelo se cambia con `GEMINI_MODEL` |

No escribas los secretos en `render.yaml` ni en archivos versionados. Render provee `PORT`; el servicio escucha en ese puerto. `COOKIE_SECURE`, `COOKIE_PATH`, `TRUST_PROXY`, `SERVE_WEB` y `MAIL_DRIVER` ya están definidos en el Blueprint.

**Consejos con IA (Gemini, nivel gratuito):** solo se envían totales por mes, categoría, presupuesto y meta (sin nombres de personas, correos ni descripciones). En el nivel gratuito Google puede usar lo enviado para mejorar sus productos. Los consejos se guardan una vez por espacio y por día en `consejo_ia`; si el modelo está saturado (HTTP 503), con error interno (500) o sin cuota por minuto (429), la API reintenta una vez y luego prueba el modelo de respaldo `GEMINI_MODEL_RESPALDO` (por defecto `gemini-flash-lite-latest`). Si todo falla, responde con consejos por reglas y no reintenta ese espacio durante 5 minutos.

Render construye el frontend y la API en etapas de build. La imagen final contiene únicamente la API compilada, las migraciones SQL, las dependencias de producción y `apps/web/dist`. El proceso corre como UID 1000 y usa `node --max-old-space-size=384`.

## 4. Comprobar el despliegue y ver logs

- Abre la URL HTTPS de Render; las rutas de React, como `/familia`, deben cargarse directamente.
- La comprobación de salud configurada es `https://<servicio>.onrender.com/api/readyz`; debe responder JSON con `estado: "ok"` y `bd: "ok"`.
- API: `https://<servicio>.onrender.com/api/healthz`.
- En el Dashboard de Render, abre el servicio y selecciona **Logs** para consultar build, arranque, migraciones y errores HTTP. No registres credenciales ni tokens.
- Comprueba el envío con el flujo de registro y revisa la actividad de correo transaccional de Brevo.

## 5. Rollback

En Render abre **Events** del servicio, identifica el deploy estable anterior y usa **Rollback** si está disponible. Alternativamente, haz deploy manual de un commit anterior desde el Dashboard o revierte la rama y espera el siguiente auto-deploy.

Las migraciones existentes deben ser compatibles con el código que se restaura. No reviertas cambios de esquema de forma automática: evalúa primero su impacto y prepara una migración hacia delante si corresponde.

## Límites del plan gratuito

- La instancia tiene aproximadamente **512 MB de RAM y 0.1 CPU**; se construye fuera del runtime y Node limita el heap a 384 MB.
- Render suspende el servicio tras **15 minutos sin tráfico**. El primer acceso posterior puede tardar cerca de **un minuto** mientras despierta.
- Neon también suspende la base tras inactividad; la primera conexión/query puede tardar más que una conexión activa. El pool tiene timeout de 15 segundos y reintenta una vez la obtención de conexión.
- Render Free ofrece **750 horas gratuitas al mes**; el límite se comparte entre servicios gratuitos de la cuenta y puede variar según la política vigente.
- La suspensión y los límites gratuitos no son apropiados para disponibilidad garantizada o cargas sostenidas.

### Opcional: monitor de disponibilidad

Puedes configurar un monitor HTTP gratuito para hacer `GET https://<servicio>.onrender.com/api/healthz` cada cinco minutos y reducir la suspensión por inactividad. `healthz` solo comprueba que la API responde, no la base; usa `/api/readyz` solo si quieres que cada ping también compruebe Neon. El monitor no garantiza disponibilidad: los proveedores pueden limitar pings, y mantener el servicio activo no elimina los límites de CPU, memoria, horas o políticas del plan.
