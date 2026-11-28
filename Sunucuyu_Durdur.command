#!/bin/zsh

echo "YouTube Media Helper sunucusu durduruluyor..."

PIDS=$(lsof -ti :8000 2>/dev/null)

if [ -z "$PIDS" ]; then
  echo "Port 8000 üzerinde çalışan sunucu bulunamadı."
else
  kill -9 $PIDS 2>/dev/null
  echo "Sunucu durduruldu (PID: $PIDS)."
fi

sleep 1.5
