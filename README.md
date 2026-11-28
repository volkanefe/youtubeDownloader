# 🎬 Local YouTube Media Helper

**Local YouTube Media Helper**, doğrudan YouTube video ve Shorts sayfalarının arayüzüne entegre olan bir **Chrome Eklentisi (Manifest V3)** ve arka planda `yt-dlp` ile çalışan yerel bir **Python FastAPI** sunucusundan oluşan medya indirme aracıdır.

Üçüncü parti reklamlı web sitelerine ihtiyaç duymadan, videoları doğrudan bilgisayarınızdaki `~/Downloads/YT_Media_Helper` klasörüne **MP4** (1080p, 720p, 480p, 360p veya En Yüksek Kalite) ya da **MP3** (192 kbps ses) formatında indirmenizi sağlar.

---

## ✨ Özellikler

* **Sayfa İçi Entegrasyon (Content Script):** Normal YouTube videolarının (`watch`) hemen altında ve YouTube Shorts (`shorts`) videolarının sağ tarafında şık, karanlık temalı kontrol paneli ekler.
* **Popup Desteği:** Tarayıcı araç çubuğundaki eklenti simgesine tıklayarak da aktif sekmedeki videoyu hızlıca indirebilirsiniz.
* **Canlı Durum Takibi & İptal:** İndirme yüzdesini, indirme hızını ve dönüştürme aşamalarını anlık olarak arayüzde gösterir; devam eden işlemleri tek tıkla iptal etmenize olanak tanır.
* **Yüksek Kalite & Ses Dönüştürme:** `yt-dlp` ve `FFmpeg` altyapısı ile yüksek çözünürlüklü video/ses birleştirme ve MP3 dönüştürme işlemlerini yerel olarak yapar.
* **macOS Hızlı Başlatma/Durdurma Betikleri:** Terminal komutlarıyla uğraşmadan sunucuyu başlatıp durdurmak için hazır `.command` betikleri içerir.

---

## 🏗️ Proje Mimarisi ve Dosya Yapısı

Proje iki ana katmandan oluşur:

```text
youtubeDownloader/
├── server.py                  # FastAPI tabanlı yerel indirme ve görev yönetim sunucusu
├── requirements.txt           # Python bağımlılıkları (fastapi, uvicorn, yt-dlp, certifi)
├── Sunucuyu_Baslat.command    # macOS için sanal ortamı aktif edip sunucuyu başlatan betik
├── Sunucuyu_Durdur.command    # macOS için 8000 portundaki sunucuyu kapatan betik
├── manifest.json              # Chrome Eklentisi (Manifest V3) yapılandırma dosyası
├── background.js              # Eklenti ve yerel API (127.0.0.1:8000) arasındaki köprü (Service Worker)
├── content.js                 # YouTube sayfalarına kontrol çubuğunu yerleştiren betik
├── content.css                # Sayfa içi arayüz ve Shorts menüsü stilleri
├── popup.html                 # Eklenti popup arayüzü
└── popup.js                   # Eklenti popup mantığı
```

---

## ⚙️ Gereksinimler (Ön Koşullar)

Kuruluma başlamadan önce sisteminizde aşağıdakilerin yüklü olduğundan emin olun:

1. **Python 3.10 veya üzeri**
2. **FFmpeg** *(Yüksek çözünürlüklü MP4 video+ses birleştirme ve MP3 dönüştürme işlemleri için zorunludur)*
   * **macOS (Homebrew ile):** `brew install ffmpeg`
   * **Windows (Winget ile):** `winget install Gyan.FFmpeg`
   * **Linux (Ubuntu/Debian):** `sudo apt update && sudo apt install ffmpeg`
3. **Google Chrome** (veya Chromium tabanlı Brave, Edge vb. bir tarayıcı)

---

## 🚀 Kurulum Kılavuzu

### 1. Projeyi İndirin
Depoyu bilgisayarınıza klonlayın ve proje dizinine girin:

```bash
git clone https://github.com/KULLANICI_ADINIZ/local-youtube-media-helper.git
cd local-youtube-media-helper
```

### 2. Python Sanal Ortamını Oluşturun ve Bağımlılıkları Yükleyin

**macOS / Linux:**
```bash
python3 -m venv .venv
source .venv/bin/activate
pip install --upgrade pip
pip install -r requirements.txt
```

**Windows (PowerShell):**
```powershell
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install --upgrade pip
pip install -r requirements.txt
```

### 3. Chrome Eklentisini Tarayıcıya Yükleyin

1. Google Chrome'u açın ve adres çubuğuna `chrome://extensions/` yazıp Enter'a basın.
2. Sağ üst köşedeki **Geliştirici modu (Developer mode)** anahtarını açık konuma getirin.
3. Sol üstte beliren **Paketlenmemiş öğe yükle (Load unpacked)** butonuna tıklayın.
4. Proje dosyalarının bulunduğu klasörü (`local-youtube-media-helper`) seçin.
5. Eklentinin yüklendiğini ve aktif olduğunu doğrulayın.

---

## ▶️ Çalıştırma ve Kullanım

Eklentinin çalışabilmesi için yerel arka plan sunucusunun `http://127.0.0.1:8000` adresinde çalışıyor olması gerekir.

### Adım 1: Yerel Sunucuyu Başlatın

* **Terminal Üzerinden (Tüm İşletim Sistemleri):**
  Sanal ortamınız aktifken proje klasöründe şu komutu çalıştırın:
  ```bash
  uvicorn server:app --host 127.0.0.1 --port 8000 --reload
  ```

* **macOS Kullanıcıları İçin Kısayol (`Sunucuyu_Baslat.command`):**
  > **Not:** `Sunucuyu_Baslat.command` dosyasındaki `PROJECT_DIR` değişkenini kendi proje dizininize göre güncellemeyi unutmayın:
  > ```zsh
  > PROJECT_DIR="/SIZIN/PROJE/YOLUNUZ/youtubeDownloader"
  > ```
  Gerekirse dosyaya çalıştırma izni verin:
  ```bash
  chmod +x Sunucuyu_Baslat.command Sunucuyu_Durdur.command
  ```
  Ardından `Sunucuyu_Baslat.command` dosyasına çift tıklayarak sunucuyu başlatabilir, işiniz bittiğinde `Sunucuyu_Durdur.command` ile kapatabilirsiniz.

### Adım 2: Video veya Ses İndirin

1. YouTube'da herhangi bir video veya Shorts sayfasını açın.
2. Video oynatıcısının hemen altında beliren **Yerel İndirici** çubuğundan istediğiniz çözünürlüğü seçin.
3. **MP4** veya **MP3** butonuna tıklayın.
4. İndirme durumunu çubuk üzerinden canlı olarak takip edin. İşlem tamamlandığında dosyalar otomatik olarak şu klasöre kaydedilir:
   * **macOS / Linux:** `~/Downloads/YT_Media_Helper/`
   * **Windows:** `C:\Users\<KullanıcıAdı>\Downloads\YT_Media_Helper\`

---

## 🔌 Yerel API Uç Noktaları (Geliştiriciler İçin)

Sunucu çalışırken `http://127.0.0.1:8000/docs` adresinden Swagger arayüzüne erişebilirsiniz.

| Metot | Uç Nokta | Açıklama |
| :--- | :--- | :--- |
| `GET` | `/health` | Sunucunun ayakta olup olmadığını ve indirme dizinini döndürür. |
| `POST` | `/download` | Yeni bir indirme görevi başlatır (`url`, `format`, `quality`). |
| `GET` | `/status/{job_id}` | İlgili görevin anlık durumunu ve yüzdesini döndürür. |
| `POST` | `/cancel/{job_id}` | Devam eden indirme görevini iptal eder. |

---

## 🛠️ Sorun Giderme

* **"Yerel sunucuya bağlanılamadı" hatası:** `uvicorn` sunucusunun çalıştığından ve `http://127.0.0.1:8000/health` adresinin yanıt verdiğinden emin olun.
* **MP3 dönüşümü başarısız oluyor veya MP4 videoda ses yok:** Sisteminizde `ffmpeg` kurulu değildir veya sistem `PATH` değişkenine eklenmemiştir. Terminalde `ffmpeg -version` yazarak kurulumu doğrulayın.
* **YouTube indirme hatası (`HTTP Error 403` vb.):** YouTube altyapı değişiklikleri nedeniyle `yt-dlp` paketinin güncellenmesi gerekebilir. Sanal ortamda `pip install -U yt-dlp` komutunu çalıştırıp sunucuyu yeniden başlatın.

---

## ⚠️ Yasal Uyarı

Bu proje yalnızca kişisel kullanım ve eğitim amaçlı geliştirilmiştir. Telif hakkıyla korunan içeriklerin izinsiz indirilmesi ve dağıtılması YouTube Hizmet Şartları'na ve yerel yasalara aykırı olabilir. Tüm sorumluluk kullanıcıya aittir.
