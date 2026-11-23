# Despliegue en servidor propio (Docker)

Kmella corre en una máquina virtual con Docker Compose: nada se duerme.

```
Internet ──443──> caddy ──> frontend (Next.js) ──red interna──> backend (Express)
                       └──> n8n (editor y webhooks)              <──> n8n
```

- **Caddy** pone HTTPS automático (Let's Encrypt) y es lo único expuesto a internet (puertos 80 y 443).
- **backend** no es público: el navegador siempre pasa por las rutas `/api` de Next.
- **n8n** guarda flujos y credenciales en un volumen (`n8n_data`), así que no se pierden al reiniciar.
- Los datos de la app siguen en **Supabase**.

## Primera instalación

```bash
# 1. En el servidor (Debian/Ubuntu), una sola vez
git clone <repo> kmella && cd kmella/deploy/server
sudo bash setup.sh          # Docker, swap de 2 GB, límites de logs
# cerrar la sesión SSH y volver a entrar

# 2. Configuración (nunca va al repositorio)
cp .env.example .env && nano .env

# 3. Levantar todo
docker compose up -d --build
```

Sin dominio propio sirve [sslip.io](https://sslip.io): con la IP `34.123.45.67`,
`WEB_HOST=kmella.34.123.45.67.sslip.io` y `N8N_HOST=n8n.34.123.45.67.sslip.io`.

## Actualizar a la última versión

```bash
cd kmella && git pull
cd deploy/server && docker compose up -d --build
```

## Revisar

```bash
docker compose ps                 # estado y salud de cada servicio
docker compose logs -f backend    # logs en vivo (también frontend, n8n, caddy)
docker compose restart frontend   # reiniciar uno
```

Si cambia la URL pública, actualizar también en Supabase (Authentication → URL Configuration:
Site URL y Redirect URLs) y `LEGAL.site` en `frontend/src/lib/legal.ts`.
