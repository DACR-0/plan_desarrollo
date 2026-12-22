# SIGEPU — Guía de Instalación en Servidor

**Versión:** 1.0
**Fecha:** Noviembre 2026
**Dirigido a:** responsable de infraestructura / despliegue

Esta guía explica, paso a paso, cómo preparar un servidor Linux desde cero y dejar SIGEPU funcionando en producción con **MySQL**, **Node.js**, **PM2** y **Nginx**, con HTTPS, firewall y copias de seguridad automáticas.

---

## Tabla de Contenidos

1. [Arquitectura del despliegue](#1-arquitectura-del-despliegue)
2. [Requisitos del servidor](#2-requisitos-del-servidor)
3. [Preparación inicial del sistema](#3-preparación-inicial-del-sistema)
4. [Instalación y configuración de MySQL](#4-instalación-y-configuración-de-mysql)
5. [Instalación de Node.js](#5-instalación-de-nodejs)
6. [Descarga del aplicativo](#6-descarga-del-aplicativo)
7. [Creación de la base de datos](#7-creación-de-la-base-de-datos)
8. [Configuración del backend](#8-configuración-del-backend)
9. [Compilación del frontend](#9-compilación-del-frontend)
10. [Instalación y configuración de PM2](#10-instalación-y-configuración-de-pm2)
11. [Instalación y configuración de Nginx](#11-instalación-y-configuración-de-nginx)
12. [Certificado HTTPS](#12-certificado-https)
13. [Firewall](#13-firewall)
14. [Copias de seguridad automáticas](#14-copias-de-seguridad-automáticas)
15. [Verificación final](#15-verificación-final)
16. [Actualizar el aplicativo](#16-actualizar-el-aplicativo)
17. [Solución de problemas](#17-solución-de-problemas)
18. [Resumen de rutas y comandos](#18-resumen-de-rutas-y-comandos)

---

## 1. Arquitectura del despliegue

```
                    Internet / Intranet
                           │  HTTPS (443)
                ┌──────────▼───────────┐
                │        NGINX         │
                │  · Sirve el frontend │  /var/www/sigepu/client/dist
                │    compilado (React) │
                │  · /api/* ──────────┐│
                └─────────────────────┼┘
                                      │ http://127.0.0.1:4000
                ┌─────────────────────▼┐
                │  PM2 → Node.js       │  /var/www/sigepu/server
                │  Backend Express     │  (reinicio automático, logs)
                └──────────┬───────────┘
                           │ 127.0.0.1:3306
                ┌──────────▼───────────┐
                │        MySQL 8       │  base de datos: sigepu
                └──────────────────────┘
```

- Solo Nginx queda expuesto (puertos 80 y 443). El backend (4000) y MySQL (3306) **no** se publican.
- Frontend y API se sirven bajo el **mismo dominio**: el frontend llama a `/api/...` con ruta relativa, por lo que no se configura ninguna URL de API en el cliente.
- Los documentos soporte de las solicitudes se guardan en `server/uploads/` y solo se descargan a través de la API autenticada.

---

## 2. Requisitos del servidor

### Sistema operativo

Esta guía usa **Ubuntu Server 24.04 LTS** (64 bits). En Debian 12 los comandos son prácticamente iguales.

### Hardware recomendado

| Recurso | Mínimo | Recomendado |
|---|---|---|
| CPU | 1 vCPU | 2 vCPU |
| RAM | 2 GB | 4 GB |
| Disco | 20 GB | 40 GB o más (los adjuntos y respaldos crecen con el uso) |

> Compilar el frontend consume cerca de 1 GB de RAM. Con 2 GB de RAM o menos, cree un archivo swap (ver §3.4).

### Antes de empezar, tenga a mano

- Acceso SSH al servidor con un usuario con permisos `sudo`.
- Un **nombre de dominio** apuntando a la IP pública del servidor (registro DNS tipo A), por ejemplo `sigepu.midominio.edu.co`. Sin dominio se puede instalar por IP, pero no se podrá obtener un certificado HTTPS de Let's Encrypt (ver §12.3).
- Acceso de lectura al repositorio `https://github.com/DACR-0/plan_desarrollo.git`.

> ⚠️ El servidor descarga el código desde GitHub. Verifique que **todos los cambios estén confirmados (commit) y publicados (push)** en el repositorio antes de instalar.

En esta guía se usan estos valores de ejemplo. **Reemplácelos por los suyos:**

| Valor de ejemplo | Significado |
|---|---|
| `sigepu.midominio.edu.co` | Dominio del aplicativo |
| `ClaveSeguraBD_2026!` | Contraseña del usuario de base de datos de la aplicación |
| `ClaveRespaldo_2026!` | Contraseña del usuario de base de datos para respaldos |
| `admin@midominio.edu.co` | Correo para avisos del certificado HTTPS |

---

## 3. Preparación inicial del sistema

Conéctese por SSH al servidor:

```bash
ssh usuario@IP_DEL_SERVIDOR
```

### 3.1 Actualizar el sistema

```bash
sudo apt update && sudo apt upgrade -y
sudo apt install -y git curl unzip build-essential ca-certificates gnupg
```

### 3.2 Zona horaria

Ajusta la hora de los logs, de los respaldos y de las tareas programadas:

```bash
sudo timedatectl set-timezone America/Bogota
timedatectl            # verificar
```

### 3.3 Usuario del sistema para la aplicación

La aplicación se ejecuta con un usuario propio, sin privilegios de administrador:

```bash
sudo adduser --system --group --home /home/sigepu --shell /bin/bash sigepu
```

### 3.4 Archivo swap (solo si el servidor tiene 2 GB de RAM o menos)

```bash
sudo fallocate -l 2G /swapfile
sudo chmod 600 /swapfile
sudo mkswap /swapfile
sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
free -h                # verificar que aparece "Swap"
```

---

## 4. Instalación y configuración de MySQL

### 4.1 Instalar

```bash
sudo apt install -y mysql-server
sudo systemctl enable --now mysql
mysql --version        # debe mostrar 8.0 o superior
```

### 4.2 Asegurar la instalación

```bash
sudo mysql_secure_installation
```

Respuestas recomendadas:

| Pregunta | Respuesta |
|---|---|
| VALIDATE PASSWORD component | `Y`, nivel `1` (MEDIUM) |
| Remove anonymous users | `Y` |
| Disallow root login remotely | `Y` |
| Remove test database | `Y` |
| Reload privilege tables | `Y` |

> En Ubuntu, el usuario `root` de MySQL entra con `sudo mysql` (autenticación por socket), sin contraseña. Así se usará en esta guía para las tareas de administración.

### 4.3 Codificación UTF-8 y acceso solo local

Cree el archivo de configuración:

```bash
sudo nano /etc/mysql/conf.d/sigepu.cnf
```

Contenido:

```ini
[mysqld]
character-set-server = utf8mb4
collation-server     = utf8mb4_unicode_ci
bind-address         = 127.0.0.1
mysqlx-bind-address  = 127.0.0.1

[client]
default-character-set = utf8mb4

[mysql]
default-character-set = utf8mb4

[mysqldump]
default-character-set = utf8mb4
```

> La sección `[client]` evita el problema de acentos dañados (`Investigaci├│n`) que ocurre cuando un script se carga con otra codificación.

Reinicie y verifique:

```bash
sudo systemctl restart mysql
sudo mysql -e "SHOW VARIABLES LIKE 'character_set_server'; SHOW VARIABLES LIKE 'bind_address';"
```

Debe mostrar `utf8mb4` y `127.0.0.1`.

### 4.4 Usuarios de base de datos

La aplicación **no** debe usar `root`. Cree un usuario para la aplicación y otro, de solo lectura, para los respaldos:

```bash
sudo mysql
```

```sql
-- Usuario de la aplicación: solo lectura y escritura de datos
CREATE USER 'sigepu_app'@'localhost' IDENTIFIED BY 'ClaveSeguraBD_2026!';
GRANT SELECT, INSERT, UPDATE, DELETE ON sigepu.* TO 'sigepu_app'@'localhost';

-- Usuario de respaldos: solo lectura
CREATE USER 'sigepu_backup'@'localhost' IDENTIFIED BY 'ClaveRespaldo_2026!';
GRANT SELECT, SHOW VIEW, TRIGGER, LOCK TABLES ON sigepu.* TO 'sigepu_backup'@'localhost';

FLUSH PRIVILEGES;
EXIT;
```

> Los permisos pueden otorgarse antes de que exista la base `sigepu`; se aplican cuando se cree. Las migraciones de estructura (crear o alterar tablas) se ejecutan siempre como `root` con `sudo mysql`, nunca con `sigepu_app`.

---

## 5. Instalación de Node.js

Instale la versión **LTS** vigente de Node.js (24.x) desde el repositorio oficial de NodeSource:

```bash
curl -fsSL https://deb.nodesource.com/setup_24.x | sudo -E bash -
sudo apt install -y nodejs
node -v                # v24.x.x
npm -v
```

> El aplicativo requiere Node.js 18 o superior. No instale el paquete `nodejs` que trae Ubuntu por defecto, porque es una versión antigua.

---

## 6. Descarga del aplicativo

### 6.1 Crear la carpeta de instalación

```bash
sudo mkdir -p /var/www/sigepu
sudo chown sigepu:sigepu /var/www/sigepu
```

### 6.2 Clonar el repositorio como usuario `sigepu`

```bash
sudo -iu sigepu
git clone https://github.com/DACR-0/plan_desarrollo.git /var/www/sigepu
cd /var/www/sigepu
git log -1 --oneline   # confirmar que descargó la versión esperada
exit
```

> Si el repositorio es **privado**, GitHub pedirá credenciales. Use un *Personal Access Token* (con permiso de solo lectura sobre el repositorio) como contraseña, o configure una *deploy key* SSH para el usuario `sigepu` y clone con `git@github.com:DACR-0/plan_desarrollo.git`.

---

## 7. Creación de la base de datos

Elija **una** de las dos opciones.

### Opción A — Instalación nueva con datos de ejemplo

El archivo `base_de_datos/sigepu_completo.sql` crea la base `sigepu` con la estructura final completa y datos de ejemplo:

```bash
sudo mysql --default-character-set=utf8mb4 < /var/www/sigepu/base_de_datos/sigepu_completo.sql
```

Verifique:

```bash
sudo mysql sigepu -e "SHOW TABLES; SELECT email, rol FROM usuarios;"
```

Debe listar 15 tablas, la vista `v_avance_areas` y 7 usuarios de ejemplo.

> 🔐 **Obligatorio en producción:** todos los usuarios de ejemplo tienen la contraseña `Admin123!`. Después de la instalación (§15), ingrese como `admin@universidad.edu`, cree los usuarios reales y **desactive o cambie la contraseña** de todos los usuarios de ejemplo.

### Opción B — Trasladar una base de datos existente (con datos reales)

En el equipo donde está la base actual, genere un respaldo:

```bash
mysqldump -u root -p --default-character-set=utf8mb4 --single-transaction --no-tablespaces sigepu > sigepu_respaldo.sql
```

Cópielo al servidor (desde el equipo de origen):

```bash
scp sigepu_respaldo.sql usuario@IP_DEL_SERVIDOR:/tmp/
```

En el servidor, cree la base vacía y restaure:

```bash
sudo mysql -e "CREATE DATABASE sigepu CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
sudo mysql --default-character-set=utf8mb4 sigepu < /tmp/sigepu_respaldo.sql
rm /tmp/sigepu_respaldo.sql
```

> Si la base de origen no tiene todavía la versión 3.0 del esquema, aplique las migraciones que falten (ver `docs/arquitectura_y_metodologia.md` §12).
> Copie también los documentos soporte: la carpeta `server/uploads/` del equipo de origen debe quedar en `/var/www/sigepu/server/uploads/` (ver §8.3).

---

## 8. Configuración del backend

### 8.1 Instalar dependencias

```bash
sudo -iu sigepu
cd /var/www/sigepu/server
npm ci --omit=dev
```

### 8.2 Archivo de variables de entorno

Genere una clave secreta para firmar las sesiones (JWT):

```bash
openssl rand -hex 64
```

Copie el resultado y cree el archivo `.env`:

```bash
cp .env.example .env
nano .env
```

Contenido para producción:

```env
PORT=4000

DB_HOST=127.0.0.1
DB_PORT=3306
DB_USER=sigepu_app
DB_PASSWORD=ClaveSeguraBD_2026!
DB_NAME=sigepu

JWT_SECRET=pegue_aqui_la_clave_generada_con_openssl
JWT_EXPIRES_IN=24h

CLIENT_URL=https://sigepu.midominio.edu.co
```

| Variable | Descripción |
|---|---|
| `PORT` | Puerto interno del backend. Nginx lo usa en §11; si lo cambia, cámbielo en ambos lados |
| `DB_*` | Conexión a MySQL con el usuario creado en §4.4 |
| `JWT_SECRET` | Clave para firmar las sesiones. Si se cambia, todos los usuarios deben volver a iniciar sesión |
| `JWT_EXPIRES_IN` | Duración de la sesión |
| `CLIENT_URL` | URL pública del aplicativo (origen permitido por CORS) |

Proteja el archivo, que contiene contraseñas:

```bash
chmod 600 .env
```

### 8.3 Carpeta de documentos soporte

```bash
mkdir -p /var/www/sigepu/server/uploads
chmod 750 /var/www/sigepu/server/uploads
```

Si trasladó una base existente (Opción B), copie aquí los archivos de la carpeta `uploads` del equipo de origen y asígnelos al usuario `sigepu`:

```bash
# como su usuario administrador (no como sigepu)
sudo chown -R sigepu:sigepu /var/www/sigepu/server/uploads
```

### 8.4 Prueba rápida

```bash
cd /var/www/sigepu/server
node index.js
```

Debe mostrar `SIGEPU Backend corriendo en http://localhost:4000` y `✅ Conectado a MySQL`. En otra terminal SSH:

```bash
curl http://127.0.0.1:4000/api/health      # {"status":"OK",...}
```

Detenga el proceso con `Ctrl + C`. PM2 lo ejecutará de forma permanente en §10.

---

## 9. Compilación del frontend

Aún como usuario `sigepu`:

```bash
cd /var/www/sigepu/client
npm ci
npm run build
ls dist                 # debe contener index.html y la carpeta assets/
exit
```

El resultado queda en `/var/www/sigepu/client/dist`, la carpeta que publicará Nginx.

> El aviso *"Some chunks are larger than 500 kB"* es informativo y no impide el funcionamiento.

---

## 10. Instalación y configuración de PM2

PM2 mantiene el backend en ejecución, lo reinicia si falla y lo inicia automáticamente al encender el servidor.

### 10.1 Instalar

```bash
sudo npm install -g pm2
pm2 -v
```

### 10.2 Archivo de configuración

```bash
sudo -iu sigepu
nano /var/www/sigepu/ecosystem.config.cjs
```

Contenido:

```js
module.exports = {
  apps: [
    {
      name: 'sigepu-api',
      cwd: '/var/www/sigepu/server',   // obligatorio: el backend lee .env de esta carpeta
      script: 'index.js',
      exec_mode: 'fork',
      instances: 1,
      env: {
        NODE_ENV: 'production',
      },
      max_memory_restart: '500M',      // reinicia si supera 500 MB de RAM
      restart_delay: 3000,
      time: true,                      // agrega fecha y hora a cada línea del log
    },
  ],
};
```

> El archivo `ecosystem.config.cjs` no está en el repositorio, así que `git pull` no lo modifica ni genera conflictos.

### 10.3 Iniciar la aplicación

```bash
cd /var/www/sigepu
pm2 start ecosystem.config.cjs
pm2 status              # sigepu-api debe aparecer como "online"
pm2 logs sigepu-api --lines 20
```

### 10.4 Rotación de logs

Evita que los logs llenen el disco:

```bash
pm2 install pm2-logrotate
pm2 set pm2-logrotate:max_size 10M
pm2 set pm2-logrotate:retain 14
pm2 set pm2-logrotate:compress true
```

### 10.5 Inicio automático con el servidor

```bash
pm2 save
exit
```

Como su usuario administrador:

```bash
sudo env PATH=$PATH:/usr/bin pm2 startup systemd -u sigepu --hp /home/sigepu
sudo systemctl status pm2-sigepu --no-pager
```

> Para comprobarlo, reinicie el servidor (`sudo reboot`) y, al volver a conectarse, ejecute `sudo -iu sigepu pm2 status`.

### 10.6 Comandos útiles de PM2

Ejecútelos como usuario `sigepu` (`sudo -iu sigepu`):

| Comando | Para qué sirve |
|---|---|
| `pm2 status` | Estado de la aplicación |
| `pm2 logs sigepu-api` | Ver logs en vivo (`Ctrl + C` para salir) |
| `pm2 reload sigepu-api` | Reiniciar tras una actualización |
| `pm2 restart sigepu-api` | Reinicio completo |
| `pm2 monit` | Monitor de CPU y memoria |

---

## 11. Instalación y configuración de Nginx

### 11.1 Instalar

```bash
sudo apt install -y nginx
sudo systemctl enable --now nginx
```

### 11.2 Configuración del sitio

```bash
sudo nano /etc/nginx/sites-available/sigepu
```

Contenido:

```nginx
server {
    listen 80;
    listen [::]:80;
    server_name sigepu.midominio.edu.co;

    # Frontend compilado (React)
    root  /var/www/sigepu/client/dist;
    index index.html;

    # Solicitudes de cambio: hasta 10 archivos de 10 MB cada uno
    client_max_body_size 110M;

    access_log /var/log/nginx/sigepu.access.log;
    error_log  /var/log/nginx/sigepu.error.log;

    # Encabezados de seguridad
    add_header X-Content-Type-Options "nosniff" always;
    add_header X-Frame-Options "SAMEORIGIN" always;
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;
    server_tokens off;

    # Compresión
    gzip on;
    gzip_min_length 1024;
    gzip_types text/plain text/css application/javascript application/json image/svg+xml;

    # API → backend Node.js gestionado por PM2
    location /api/ {
        proxy_pass         http://127.0.0.1:4000;
        proxy_http_version 1.1;
        proxy_set_header   Host              $host;
        proxy_set_header   X-Real-IP         $remote_addr;
        proxy_set_header   X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header   X-Forwarded-Proto $scheme;
        proxy_read_timeout 120s;          # reportes PDF / Excel grandes
        proxy_send_timeout 120s;
    }

    # Los documentos soporte solo se descargan por la API autenticada
    location /uploads/ {
        return 404;
    }

    # Archivos del build con nombre versionado: caché larga
    location /assets/ {
        expires 1y;
        try_files $uri =404;
    }

    # index.html nunca en caché, para que las actualizaciones se vean de inmediato
    location = /index.html {
        expires -1;
    }

    # Aplicación de una sola página: toda ruta desconocida carga index.html
    location / {
        try_files $uri $uri/ /index.html;
    }

    # Bloquear archivos ocultos (.env, .git, etc.), excepto la validación de Certbot
    location ~ /\.(?!well-known/) {
        deny all;
    }
}
```

> **Instalación por IP (sin dominio):** use `server_name _;` en lugar del dominio.

### 11.3 Activar el sitio

```bash
sudo ln -s /etc/nginx/sites-available/sigepu /etc/nginx/sites-enabled/sigepu
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t                 # debe decir "syntax is ok" y "test is successful"
sudo systemctl reload nginx
```

### 11.4 Permisos de lectura

Nginx se ejecuta como el usuario `www-data` y necesita leer `client/dist`:

```bash
sudo chmod 755 /var/www/sigepu /var/www/sigepu/client
sudo chmod -R o+rX /var/www/sigepu/client/dist
```

Abra `http://sigepu.midominio.edu.co` en el navegador. Debe aparecer la pantalla de inicio de sesión.

---

## 12. Certificado HTTPS

### 12.1 Obtener el certificado (Let's Encrypt)

El dominio ya debe apuntar al servidor y el puerto 80 debe estar abierto (§13).

```bash
sudo apt install -y certbot python3-certbot-nginx
sudo certbot --nginx -d sigepu.midominio.edu.co -m admin@midominio.edu.co --agree-tos --redirect
```

Certbot modifica `/etc/nginx/sites-available/sigepu`: agrega el bloque HTTPS y redirige HTTP → HTTPS.

### 12.2 Renovación automática

Certbot instala un temporizador que renueva el certificado antes de que venza. Compruebe que funciona:

```bash
sudo systemctl list-timers | grep certbot
sudo certbot renew --dry-run
```

### 12.3 Servidor sin dominio público (intranet)

Let's Encrypt necesita un dominio público. En una red interna:

- Solicite al área de TI un certificado institucional para el nombre interno del servidor y configúrelo en Nginx con `ssl_certificate` y `ssl_certificate_key`, o
- Opere temporalmente solo por HTTP dentro de la red interna. **No** exponga el aplicativo a Internet sin HTTPS: las contraseñas viajarían sin cifrar.

Recuerde que `CLIENT_URL` en `server/.env` debe coincidir con la URL real (`https://...` o `http://...`). Si la cambia, reinicie el backend con `pm2 reload sigepu-api`.

---

## 13. Firewall

Permita solo SSH y Nginx. Los puertos 4000 (backend) y 3306 (MySQL) quedan cerrados al exterior.

```bash
sudo ufw allow OpenSSH
sudo ufw allow 'Nginx Full'      # puertos 80 y 443
sudo ufw enable
sudo ufw status verbose
```

> ⚠️ Ejecute `ufw allow OpenSSH` **antes** de `ufw enable`; de lo contrario perderá la conexión SSH.

---

## 14. Copias de seguridad automáticas

Se respaldan diariamente la base de datos y la carpeta de documentos soporte, conservando 14 días.

### 14.1 Credenciales del usuario de respaldo

```bash
sudo -iu sigepu
nano ~/.my.cnf
```

```ini
[mysqldump]
user     = sigepu_backup
password = ClaveRespaldo_2026!
```

```bash
chmod 600 ~/.my.cnf
exit
```

### 14.2 Script de respaldo

```bash
sudo mkdir -p /var/backups/sigepu
sudo chown sigepu:sigepu /var/backups/sigepu
sudo chmod 750 /var/backups/sigepu
sudo nano /usr/local/bin/sigepu-backup.sh
```

Contenido:

```bash
#!/bin/bash
# Respaldo diario de SIGEPU: base de datos + documentos soporte
set -euo pipefail

DEST=/var/backups/sigepu
FECHA=$(date +%F_%H%M)

mysqldump --defaults-file=/home/sigepu/.my.cnf \
  --single-transaction --no-tablespaces --default-character-set=utf8mb4 \
  sigepu | gzip > "$DEST/sigepu_$FECHA.sql.gz"

tar -czf "$DEST/uploads_$FECHA.tar.gz" -C /var/www/sigepu/server uploads

# Conservar solo los últimos 14 días
find "$DEST" -type f -mtime +14 -delete
```

```bash
sudo chmod 755 /usr/local/bin/sigepu-backup.sh
sudo -iu sigepu /usr/local/bin/sigepu-backup.sh     # prueba manual
ls -lh /var/backups/sigepu
```

### 14.3 Programar el respaldo diario

```bash
sudo -iu sigepu crontab -e
```

Agregue al final (todos los días a las 2:00 a. m.):

```cron
0 2 * * * /usr/local/bin/sigepu-backup.sh >> /home/sigepu/backup.log 2>&1
```

> Copie periódicamente los respaldos **fuera del servidor** (otro servidor, almacenamiento institucional o nube). Un respaldo en el mismo disco no protege ante una falla del disco.

### 14.4 Restaurar un respaldo

```bash
# Detener la aplicación
sudo -iu sigepu pm2 stop sigepu-api

# Restaurar base de datos (reemplaza los datos actuales)
gunzip < /var/backups/sigepu/sigepu_AAAA-MM-DD_HHMM.sql.gz | sudo mysql --default-character-set=utf8mb4 sigepu

# Restaurar documentos soporte
sudo tar -xzf /var/backups/sigepu/uploads_AAAA-MM-DD_HHMM.tar.gz -C /var/www/sigepu/server
sudo chown -R sigepu:sigepu /var/www/sigepu/server/uploads

# Iniciar de nuevo
sudo -iu sigepu pm2 start sigepu-api
```

---

## 15. Verificación final

| # | Verificación | Resultado esperado |
|---|---|---|
| 1 | `curl -I https://sigepu.midominio.edu.co` | `HTTP/2 200` |
| 2 | `curl https://sigepu.midominio.edu.co/api/health` | `{"status":"OK",...}` |
| 3 | `curl -I http://sigepu.midominio.edu.co` | Redirección `301` a HTTPS |
| 4 | Abrir el sitio e iniciar sesión como administrador | Ingresa al sistema |
| 5 | Recargar el navegador (F5) en `/solicitudes` | La página carga (no muestra 404) |
| 6 | Como encargado, registrar una solicitud con un PDF adjunto | Se registra sin error 413 |
| 7 | Abrir el detalle y descargar el adjunto | El archivo se descarga |
| 8 | `curl -I https://sigepu.midominio.edu.co/uploads/x.pdf` | `404` |
| 9 | Desde otro equipo: `nc -zv IP_DEL_SERVIDOR 4000` y `3306` | Conexión rechazada |
| 10 | `sudo reboot` y volver a probar el punto 2 | El backend inicia solo |
| 11 | Acentos en nombres de áreas y usuarios | Se ven correctamente (`Investigación`) |

### Tareas posteriores a la instalación

1. Cambiar la contraseña o desactivar los **usuarios de ejemplo** (`Admin123!`).
2. Crear los usuarios reales y asignar el **encargado** y el **líder** de cada área en **Usuarios**.
3. Asignar cada variable a su área estratégica.
4. Crear y activar el **período de seguimiento** en **Períodos**.

---

## 16. Actualizar el aplicativo

Cuando haya una nueva versión publicada en el repositorio:

```bash
# 1. Respaldo previo
sudo -iu sigepu /usr/local/bin/sigepu-backup.sh

# 2. Descargar el código y reinstalar dependencias
sudo -iu sigepu
cd /var/www/sigepu
git pull
cd server && npm ci --omit=dev
cd ../client && npm ci && npm run build
exit

# 3. Migraciones de base de datos (solo si la versión incluye una nueva)
sudo mysql --default-character-set=utf8mb4 sigepu < /var/www/sigepu/migration_NOMBRE.sql

# 4. Reiniciar el backend
sudo -iu sigepu pm2 reload sigepu-api
```

> Revise las notas de la versión o el historial de `docs/arquitectura_y_metodologia.md` para saber si hay migraciones nuevas. Aplique cada migración **una sola vez**.

Si `git pull` falla por cambios locales, ejecute `git status` para ver qué archivos se modificaron en el servidor. El código no debe editarse directamente en producción.

---

## 17. Solución de problemas

| Síntoma | Causa probable | Solución |
|---|---|---|
| **502 Bad Gateway** | El backend no está en ejecución | `sudo -iu sigepu pm2 status` y `pm2 logs sigepu-api`; corrija el error y ejecute `pm2 restart sigepu-api` |
| Log: `❌ Error MySQL: Access denied` | Usuario o contraseña incorrectos en `.env` | Revise `DB_USER` y `DB_PASSWORD`; pruebe con `mysql -u sigepu_app -p sigepu` |
| Log: `Error MySQL: Unknown database 'sigepu'` | No se creó la base | Repita §7 |
| Log: `SELECT command denied` | Faltan permisos al usuario | Repita los `GRANT` de §4.4 |
| **413 Request Entity Too Large** al adjuntar | Límite de Nginx | Verifique `client_max_body_size 110M;` y `sudo systemctl reload nginx` |
| 404 al recargar una página | Falta la regla de aplicación de una sola página | Verifique `try_files $uri $uri/ /index.html;` en `location /` |
| Página en blanco o error 403 de Nginx | Nginx no puede leer `dist` o no se compiló | Repita §9 y §11.4 |
| Error al subir documentos (500) | La carpeta `uploads` no es escribible | `sudo chown -R sigepu:sigepu /var/www/sigepu/server/uploads` |
| La sesión se cierra a cada momento | Cambió `JWT_SECRET` o el reloj del servidor está desfasado | Verifique la hora con `timedatectl`; inicie sesión de nuevo |
| Acentos dañados (`Investigaci├│n`) | Script cargado sin UTF-8 | Configure §4.3 y cargue siempre con `--default-character-set=utf8mb4` |
| El encargado ve *"fuera de las fechas habilitadas"* el último día del período por la noche | El backend compara las fechas del período en **hora UTC** (UTC-5 en Colombia): desde las 7:00 p. m. hora local ya cuenta como el día siguiente | Programe el cierre del período un día después de la fecha límite real |
| Certbot falla | El dominio no apunta al servidor o el puerto 80 está cerrado | Verifique con `dig sigepu.midominio.edu.co` y `sudo ufw status` |

### Dónde consultar los logs

| Componente | Comando o ruta |
|---|---|
| Backend | `sudo -iu sigepu pm2 logs sigepu-api` (archivos en `/home/sigepu/.pm2/logs/`) |
| Nginx | `/var/log/nginx/sigepu.error.log` y `sigepu.access.log` |
| MySQL | `/var/log/mysql/error.log` |
| Respaldos | `/home/sigepu/backup.log` |

---

## 18. Resumen de rutas y comandos

### Rutas

| Elemento | Ruta |
|---|---|
| Código del aplicativo | `/var/www/sigepu` |
| Variables de entorno | `/var/www/sigepu/server/.env` |
| Documentos soporte | `/var/www/sigepu/server/uploads` |
| Frontend compilado | `/var/www/sigepu/client/dist` |
| Configuración de PM2 | `/var/www/sigepu/ecosystem.config.cjs` |
| Sitio de Nginx | `/etc/nginx/sites-available/sigepu` |
| Configuración de MySQL | `/etc/mysql/conf.d/sigepu.cnf` |
| Respaldos | `/var/backups/sigepu` |
| Script de respaldo | `/usr/local/bin/sigepu-backup.sh` |

### Servicios

| Acción | Comando |
|---|---|
| Estado general | `sudo systemctl status nginx mysql pm2-sigepu --no-pager` |
| Reiniciar backend | `sudo -iu sigepu pm2 reload sigepu-api` |
| Recargar Nginx | `sudo nginx -t && sudo systemctl reload nginx` |
| Reiniciar MySQL | `sudo systemctl restart mysql` |
| Respaldo manual | `sudo -iu sigepu /usr/local/bin/sigepu-backup.sh` |

---

*Fin de la guía de instalación en servidor.*
