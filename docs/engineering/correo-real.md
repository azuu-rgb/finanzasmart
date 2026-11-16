# Recibir los códigos de verificación en tu correo real

La API envía el código por SMTP. Por defecto usa Mailpit (bandeja de pruebas); para que llegue a tu bandeja
de entrada hay que darle las credenciales de un servidor SMTP **en tu archivo `.env` local** (nunca se sube a Git).

## Opción A · Gmail (la más rápida)
1. En tu cuenta de Google activa la **verificación en dos pasos** (Seguridad → Verificación en dos pasos).
2. Crea una **contraseña de aplicación**: https://myaccount.google.com/apppasswords → nombre "FinanzasSmart" → copia las 16 letras.
3. Crea `.env` en la raíz del repo (copia de `.env.example`) con:
   ```
   SMTP_HOST=smtp.gmail.com
   SMTP_PORT=587
   SMTP_USER=tucorreo@gmail.com
   SMTP_PASS=xxxx xxxx xxxx xxxx
   ```
4. `docker compose up -d --build api` (o `docker compose up -d` si solo cambiaste `.env`) y revisa `docker compose logs api`: debe decir **"SMTP listo"**.
5. Regístrate en http://localhost:8080 con **ese u otro correo**: el código llega a la bandeja (revisa spam la primera vez).

El remitente será tu propia cuenta de Gmail. Límite aproximado: unos 500 correos al día, suficiente para pruebas.

## Opción B · Brevo / Resend / SendGrid
Crea una cuenta, genera una clave SMTP y usa su host y puerto (587) en las mismas variables. Para enviar a **cualquier** destinatario
normalmente se debe verificar un dominio propio; con una cuenta nueva suelen permitir enviar solo a tu propio correo, lo que basta para probar.

## Si no llega
- `docker compose logs api` → busca `No se pudo autenticar con el servidor SMTP` (credenciales) o `No se pudo enviar el código`.
- Con Gmail, una contraseña normal **no** funciona: tiene que ser la de aplicación.
- Revisa spam. Puedes pedir otro código con "Reenviar código" (espera de 60 s).
- Para volver a Mailpit, borra las variables `SMTP_*` de `.env`.

## Seguridad
- `.env` está en `.gitignore`; no lo compartas ni lo pegues en chats o capturas.
- Si una contraseña de aplicación se expone, revócala en la misma página de Google y crea otra.
