#!/usr/bin/env bash
# Prepara un servidor Debian/Ubuntu recién creado para correr Kmella con Docker.
# Se corre una sola vez:  sudo bash setup.sh
set -euo pipefail

if [ "$(id -u)" -ne 0 ]; then
  echo "Corre este script con sudo" >&2
  exit 1
fi

echo "== Actualizando el sistema"
apt-get update -y
DEBIAN_FRONTEND=noninteractive apt-get upgrade -y
apt-get install -y ca-certificates curl git unattended-upgrades

# Parches de seguridad automáticos (sin reinicios automáticos)
dpkg-reconfigure -f noninteractive unattended-upgrades

echo "== Instalando Docker (repositorio oficial)"
if ! command -v docker >/dev/null; then
  curl -fsSL https://get.docker.com | sh
fi
systemctl enable --now docker

# Que el usuario que entra por SSH pueda usar docker sin sudo
if [ -n "${SUDO_USER:-}" ]; then
  usermod -aG docker "$SUDO_USER"
fi

echo "== Memoria de intercambio (swap) de 2 GB"
# Compilar Next.js pide más memoria que correrlo; el swap evita que se caiga en máquinas pequeñas
if ! swapon --show | grep -q /swapfile; then
  fallocate -l 2G /swapfile
  chmod 600 /swapfile
  mkswap /swapfile
  swapon /swapfile
  echo '/swapfile none swap sw 0 0' >> /etc/fstab
  sysctl -w vm.swappiness=10
  echo 'vm.swappiness=10' > /etc/sysctl.d/99-swappiness.conf
fi

echo "== Logs de Docker con tamaño máximo (para no llenar el disco)"
mkdir -p /etc/docker
cat > /etc/docker/daemon.json <<'JSON'
{
  "log-driver": "json-file",
  "log-opts": { "max-size": "10m", "max-file": "3" }
}
JSON
systemctl restart docker

echo "Listo. Cierra la sesión SSH y vuelve a entrar para usar docker sin sudo."
