#!/usr/bin/env bash
# ═══════════════════════════════════════════════════════════
# AI Investor Bot — VPS Initial Setup Script
# Target: Ubuntu 24.04 LTS
# Run as root: sudo bash setup_vps.sh
# ═══════════════════════════════════════════════════════════
set -euo pipefail

echo "═══════════════════════════════════════════════════════"
echo "  AI Investor Bot — VPS Setup"
echo "  $(date -Iseconds)"
echo "═══════════════════════════════════════════════════════"

# ── 1. System update ──────────────────────────────────────
echo ""
echo "[1/8] Updating system packages..."
apt-get update && apt-get upgrade -y

# ── 2. Timezone ───────────────────────────────────────────
echo ""
echo "[2/8] Setting timezone to Asia/Ho_Chi_Minh..."
timedatectl set-timezone Asia/Ho_Chi_Minh
echo "  Timezone: $(timedatectl show --property=Timezone --value)"

# ── 3. Create deploy user ────────────────────────────────
echo ""
echo "[3/8] Creating deploy user 'botadmin'..."
if id "botadmin" &>/dev/null; then
    echo "  User 'botadmin' already exists, skipping."
else
    adduser --disabled-password --gecos "Bot Admin" botadmin
    usermod -aG sudo botadmin
    # Copy SSH keys from root
    mkdir -p /home/botadmin/.ssh
    cp /root/.ssh/authorized_keys /home/botadmin/.ssh/ 2>/dev/null || true
    chown -R botadmin:botadmin /home/botadmin/.ssh
    chmod 700 /home/botadmin/.ssh
    chmod 600 /home/botadmin/.ssh/authorized_keys 2>/dev/null || true
    echo "  User 'botadmin' created with sudo access."
fi

# ── 4. SSH hardening ─────────────────────────────────────
echo ""
echo "[4/8] Hardening SSH..."
SSHD_CONFIG="/etc/ssh/sshd_config"
cp "$SSHD_CONFIG" "${SSHD_CONFIG}.bak.$(date +%s)"

# Disable root login and password auth
sed -i 's/^#\?PermitRootLogin.*/PermitRootLogin no/' "$SSHD_CONFIG"
sed -i 's/^#\?PasswordAuthentication.*/PasswordAuthentication no/' "$SSHD_CONFIG"
sed -i 's/^#\?PubkeyAuthentication.*/PubkeyAuthentication yes/' "$SSHD_CONFIG"
sed -i 's/^#\?MaxAuthTries.*/MaxAuthTries 3/' "$SSHD_CONFIG"

systemctl restart sshd
echo "  SSH: root login disabled, password auth disabled, key auth only."

# ── 5. Firewall (UFW) ───────────────────────────────────
echo ""
echo "[5/8] Configuring firewall (UFW)..."
apt-get install -y ufw
ufw default deny incoming
ufw default allow outgoing
ufw allow ssh          # Port 22
# nginx binds to 127.0.0.1 by default (NGINX_BIND_ADDR). The API has no authentication:
# reach it through an SSH tunnel (ssh -L 8080:127.0.0.1:80 user@host) instead of opening
# 80/443, until authentication + TLS are in place.
# ufw allow 80/tcp     # HTTP  (only after auth + TLS)
# ufw allow 443/tcp    # HTTPS (only after auth + TLS)
# Do NOT open PostgreSQL (5432) or API (8000) externally
echo "y" | ufw enable
ufw status verbose
echo "  Firewall: SSH, HTTP, HTTPS allowed. DB/API ports blocked externally."

# ── 6. Docker installation ───────────────────────────────
echo ""
echo "[6/8] Installing Docker Engine..."
if command -v docker &>/dev/null; then
    echo "  Docker already installed: $(docker --version)"
else
    apt-get install -y ca-certificates curl
    install -m 0755 -d /etc/apt/keyrings
    curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
    chmod a+r /etc/apt/keyrings/docker.asc
    echo \
      "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu \
      $(. /etc/os-release && echo "$VERSION_CODENAME") stable" | \
      tee /etc/apt/sources.list.d/docker.list > /dev/null
    apt-get update
    apt-get install -y docker-ce docker-ce-cli containerd.io docker-compose-plugin
    # Allow botadmin to run docker without sudo
    usermod -aG docker botadmin
    systemctl enable docker
    echo "  Docker installed: $(docker --version)"
fi

# ── 7. Unattended security upgrades ─────────────────────
echo ""
echo "[7/8] Enabling unattended security upgrades..."
apt-get install -y unattended-upgrades
dpkg-reconfigure -f noninteractive unattended-upgrades
echo "  Unattended upgrades enabled."

# ── 8. Create project directories ────────────────────────
echo ""
echo "[8/8] Creating project directories..."
PROJECT_DIR="/opt/investor_bot"
BACKUP_DIR="/opt/investor_bot_backups"
mkdir -p "$PROJECT_DIR" "$BACKUP_DIR"
chown botadmin:botadmin "$PROJECT_DIR" "$BACKUP_DIR"
echo "  Project: $PROJECT_DIR"
echo "  Backups: $BACKUP_DIR"

# ── Setup cron for backups ───────────────────────────────
echo ""
echo "Setting up daily backup cron (3:00 AM)..."
CRON_LINE="0 3 * * * POSTGRES_USER=investor_bot POSTGRES_DB=investor_bot BACKUP_DIR=$BACKUP_DIR $PROJECT_DIR/scripts/backup_db.sh >> $BACKUP_DIR/backup.log 2>&1"
(crontab -u botadmin -l 2>/dev/null | grep -v backup_db.sh; echo "$CRON_LINE") | crontab -u botadmin -
echo "  Cron job installed for botadmin."

# ── Done ─────────────────────────────────────────────────
echo ""
echo "═══════════════════════════════════════════════════════"
echo "  ✓ VPS setup complete!"
echo ""
echo "  Next steps:"
echo "  1. Log in as: ssh botadmin@<your-vps-ip>"
echo "  2. Copy project files to $PROJECT_DIR"
echo "  3. Create .env from .env.example"
echo "  4. Run: docker compose up -d"
echo "  5. Verify: ./scripts/monitor.sh"
echo "═══════════════════════════════════════════════════════"
