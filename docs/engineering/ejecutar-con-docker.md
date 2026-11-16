# Ejecutar FinanzasSmart con Docker Compose

Levanta PostgreSQL, la API y la web en contenedores separados, más Mailpit (bandeja de correo de pruebas).
Requisitos: Docker Desktop (o Docker Engine con el plugin `compose`).

```bash
docker compose up -d --build      # la primera vez tarda unos minutos
```

| Servicio | URL / puerto | Qué es |
|---|---|---|
| `web` | http://localhost:8080 | SPA React servida por nginx; reenvía `/api/*` a la API |
| `api` | http://127.0.0.1:3000 | NestJS. Al arrancar aplica las migraciones pendientes |
| `postgres` | 127.0.0.1:5432 | PostgreSQL 16 (usuario/BD/clave: `finanzas` / `finanzasmart` / `finanzas`) |
| `mailpit` | http://localhost:8025 | Aquí llegan los **códigos de verificación** de correo |

## Datos persistentes
La base vive en el volumen Docker **`finanzasmart_pgdata`**:

| Comando | Efecto sobre tus datos |
|---|---|
| `docker compose stop` / `down` / `restart` | **Se conservan** |
| `docker compose up -d --build` (tras cambiar código) | **Se conservan** |
| `docker compose down -v` | **Se borran** (empiezas de cero) |

```bash
# Ver la base desde la terminal
docker compose exec postgres psql -U finanzas finanzasmart -c "SELECT correo, estado FROM usuario;"
# Respaldo y restauración
docker compose exec -T postgres pg_dump -U finanzas finanzasmart > respaldo.sql
docker compose exec -T postgres psql -U finanzas finanzasmart < respaldo.sql
```
También puedes conectar DBeaver o TablePlus a `localhost:5432`.

## Probar tu cuenta
1. Abre http://localhost:8080 → **Crear cuenta**.
2. Abre http://localhost:8025, copia el código de 8 caracteres y escríbelo en la pantalla de verificación.
3. Cierra sesión y vuelve a entrar: ahora solo pide correo y contraseña.

## Comandos útiles
```bash
docker compose logs -f api          # registros de la API
docker compose ps                   # estado y salud de los servicios
docker compose up -d --build api    # reconstruir solo la API
```

## Notas
- Los secretos por defecto son **solo para desarrollo local**. Si expones el servicio fuera de tu equipo, define `JWT_SECRET` y `CODE_PEPPER` en un `.env` (ver `.env.example`).
- `COOKIE_SECURE=false` en el compose porque se usa HTTP en localhost; con HTTPS debe ser `true`.
- La API usa el mismo usuario de PostgreSQL que las migraciones; separar roles (migración / aplicación) queda para la Fase 5 (políticas).
