#!/bin/zsh

PROJECT_DIR="/Users/volkanefe/Desktop/youtubeDownloader"
cd "$PROJECT_DIR" || exit 1

# Sanal ortam varsa aktif et
if [ -d "$PROJECT_DIR/.venv" ]; then
  source "$PROJECT_DIR/.venv/bin/activate"
fi

# SSL sertifika yolunu ayarla
CERT_PATH=$(python3 -c "import certifi; print(certifi.where())" 2>/dev/null)
if [ -n "$CERT_PATH" ]; then
  export SSL_CERT_FILE="$CERT_PATH"
  export REQUESTS_CA_BUNDLE="$CERT_PATH"
fi

# Port 8000 zaten açıksa önce temizle
EXISTING_PID=$(lsof -ti :8000 2>/dev/null)
if [ -n "$EXISTING_PID" ]; then
  echo "Port 8000 zaten kullanımda (PID: $EXISTING_PID). Eski süreç kapatılıyor..."
  kill -9 $EXISTING_PID 2>/dev/null
  sleep 1
fi

echo "=========================================="
echo "  YouTube Media Helper Sunucusu Başlatılıyor"
echo "  Adres: http://127.0.0.1:8000"
echo "  Durdurmak için: Sunucuyu_Durdur.command"
echo "=========================================="

uvicorn server:app --host 127.0.0.1 --port 8000 --reload
