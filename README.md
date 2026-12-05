# Hand Tracking untuk HP

Hand tracking real-time di browser memakai MediaPipe Hand Landmarker. Tanpa install dan tanpa build.

## Fitur
- Deteksi 21 titik tangan (1 atau 2 tangan)
- Hitung jumlah jari yang terbuka
- Kamera depan dan belakang
- Mode "Lancar" dan "Tajam"
- Memakai GPU, otomatis pindah ke CPU jika gagal
- Frekuensi deteksi menyesuaikan kemampuan HP
- Video kamera diproses di perangkat

## Struktur
    index.html
    style.css
    app.js
    README.md

## Cara online di GitHub Pages
1. Buat repository baru (Public), misalnya `hand-tracking`.
2. Pilih **Add file > Upload files**, unggah keempat file, lalu **Commit changes**.
3. Buka **Settings > Pages**.
4. Di **Source** pilih **Deploy from a branch**, branch `main`, folder `/ (root)`, lalu **Save**.
5. Tunggu beberapa menit, lalu buka `https://USERNAME.github.io/hand-tracking/` di HP.

## Coba di komputer
    python -m http.server 8000

Buka `http://localhost:8000`. Membuka `index.html` langsung dari file tidak akan jalan.

## Tips kalau masih lag
- Pakai mode **Lancar** dan **1 Tangan**
- Pakai cahaya yang cukup
- Tutup aplikasi lain dan matikan mode hemat baterai
- Buka di Chrome atau Safari, bukan browser bawaan Instagram/WhatsApp
