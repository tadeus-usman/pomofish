# RENCANA v2 — Pomodoro "ASCII Aquarium" (layar kedua / ambient)

Status: rancangan saja, belum ada kode. Cakupan: **Fase 1 saja (web)**. TWA/HP ditunda.
Inspirasi gaya: https://sapozhkov.github.io/ascii-lab-public/01-clownfish/ (hanya gaya; kode ditulis sendiri, tidak disalin).

## 0. Ringkasan konsep
Pomodoro yang berjalan di **monitor kedua** sebagai tampilan ambient seperti screen saver. Adegan akuarium ASCII (ikan badut + anemon, latar gelap, oranye) berjalan terus dan tenang, dan timer serta sesi tampil sebagai lapisan kecil di atasnya.

## 0b. Keputusan terbaru (menggantikan bagian di bawah jika berbeda)
- **Pengaturan di awal** (layar setup, bisa keyboard atau klik, tersimpan di localStorage):
  - Focus length: 15 / 25 / 45 / 60 menit
  - Sessions: 1 / 2 / 3 / 4 / 6 / 8
  - Break length: 3 / 5 / 10 menit
- **Alur:** Focus 1 → Break → Focus 2 → ... → Focus N → selesai. Tidak ada istirahat setelah sesi terakhir, dan **tidak ada istirahat panjang** (diganti pengaturan di atas).
- **Pergantian fase:** timer berhenti dan menunggu Spasi. Cahaya adegan meredup pelan (≈2 detik): fokus 100%, istirahat 75%, menunggu 60%, jeda 80%, setup 70%.
- **Kecepatan adegan** diturunkan ke 0.6x (bisa diubah dengan tombol `[` dan `]`, tersimpan).
- **Tampilan timer:** angka besar ASCII di tengah, adegan di belakangnya diredupkan lembut agar terbaca; aksen oranye (fokus) / teal (istirahat).
- **Posisi timer:** pojok kiri atas, ukuran kecil (menggantikan "tengah"). HUD teknis dipindah ke kiri bawah.
- **Font jam** (pengaturan baru di layar setup, juga tombol `T` saat sesi): hanya dua: `pixel` (3x5 blok, default) dan `tall` (5x7 tipis). Font `segment` dan `plain` sempat dibuat lalu dihapus karena kurang bagus.
- **About & credits** (`A`, atau tombol di layar setup): kredit animasi ASCII Lab oleh Aleksandr Sapozhkov (@ascii.lab), tautan yang bisa diklik ke https://github.com/sapozhkov/ascii-lab-public dan halaman aslinya, catatan lisensi MIT, foto inspirasi Nhobgood, daftar tombol.
- **Sesi bertahan saat refresh:** status timer (fase, sesi ke berapa, sisa waktu, jeda/jalan) disimpan di localStorage dan dipulihkan. Timer yang sedang jalan lanjut dari waktu sebenarnya. Kalau waktunya habis selagi halaman tertutup, ia pindah ke fase berikutnya dan menunggu Spasi. Data lebih dari 24 jam dibuang. `Esc` dua kali menghapus sesi dan kembali ke setup.
- **Mobile + PWA (fase 1 diperluas):**
  - Menu setup, About, dan bilah tombol (start/pause, reset, skip, font, about, full, exit) kini **HTML asli** (`src/ui/panel.js`), jadi bisa di-tap. Kanvas hanya menggambar adegan dan blok timer.
  - Layar portrait: ukuran sel menyesuaikan lebar (56-90 kolom) dan skala adegan mengikuti lebar. Ponsel landscape: formulir dipadatkan agar muat tanpa gulir.
  - Di perangkat sentuh: bilah tombol selalu tampil saat menunggu, HUD teknis disembunyikan, petunjuk tombol keyboard diganti "tap [ start ]". `exit` butuh dua ketukan.
  - PWA: `manifest.webmanifest`, `service-worker.js` (network-first, cache fallback, jalan offline), ikon = satu frame adegan asli (ikan badut di depan anemon) yang dirender oleh `tools/icon.html`, tombol "install app".
  - Catatan: ponsel tidak bisa membuka `localhost` komputer; untuk dipakai di ponsel, host lewat https (mis. GitHub Pages). Tanpa https tidak ada install/offline/wake lock.
- **Pilihan adegan (baru):** baris "Scene" di layar setup, tombol `scene` di bilah, dan tombol `C` saat sesi. Dua adegan: `aquarium` (ikan badut) dan `canopy` (suasana di bawah pohon, tanpa burung). Canopy ditulis dari nol (`src/scene/canopy.js`, medan noise: tajuk, celah matahari tak beraturan, silau, berkas cahaya, kabut, batang pohon ramping, debu dan daun jatuh), terinspirasi "Bird in the Canopy" ASCII Lab tanpa menyalin kode. Ringan: ±10 ms per frame di browser tes (akuarium ±34 ms). Ide lanjutan yang belum dikerjakan: adegan berbeda per fase (fokus/istirahat), rotasi otomatis tiap sesi, adegan lain dari galeri.
- **Tombol:** Spasi mulai/jeda/lanjut, R reset fase, S lewati, Esc dua kali kembali ke setup, F layar penuh, H HUD, G glow.

## 1. Yang terlihat di referensi
- Latar biru-hitam (~`#080d14`) dengan partikel kecil seperti plankton.
- Ikan badut dari karakter ASCII: karakter padat untuk badan oranye dan pita putih, karakter tipis untuk sirip dan tepi.
- Anemon di dasar bergoyang dan memudar. Gerak ikan dari simulasi (ekor, sirip, badan melengkung sinus).
- HUD kecil monospace redup di pojok. Suasana tenang dan sinematik.

## 2. Kebutuhan

### Fungsional (Fase 1)
- Fokus 25 mnt, istirahat pendek 5, istirahat panjang 15 setiap 4 fokus. Durasi bisa diubah.
- Kontrol: mulai, jeda, lanjut, reset, lewati. **Utamanya lewat keyboard**, karena layar kedua jarang disentuh.
- Penghitung sesi (mis. `fokus 2/4`) dan total sesi hari ini.
- ~~Bunyi lembut saat fase berganti~~ — ditunda (lihat bagian 9).
- Antarmuka berbahasa Inggris. Fase selesai: timer berhenti dan menunggu tombol.
- Pengaturan dan hitungan sesi tersimpan lokal (`localStorage`).
- Mode layar penuh (F) dan sembunyikan kursor + kontrol saat tidak dipakai.

### Visual
- Animasi ikan/anemon seperti referensi. **Ikan berenang bebas terus**, tidak jadi penunjuk progres.
- Timer besar tapi redup, tidak mengalahkan adegan. Posisi: tengah atau pojok.
- Fase terbaca dari warna aksen: fokus = oranye, istirahat = teal/biru lembut.
- HUD mungil ala referensi: fase, sesi ke berapa, sisa waktu.
- Pencegah burn-in: elemen UI bergeser sangat pelan secara berkala (penting untuk layar yang menyala lama).

### Non-fungsional
- Web statis, tanpa backend, tanpa akun, tanpa instalasi.
- Hemat sumber daya: berjalan berjam-jam tanpa membuat PC panas (target 30 fps, bisa diturunkan).
- Timer akurat walau tab di-throttle browser.
- Layar tidak tidur saat berjalan (Screen Wake Lock API).
- Opsi "kurangi gerakan".

## 3. Alur pemakaian
1. Buka halaman di monitor kedua, tekan F untuk layar penuh. Ikan berenang tenang, timer 25:00.
2. Spasi = mulai. Fase fokus berjalan, kontrol memudar setelah beberapa detik.
3. Fokus selesai: timer berhenti, aksen berubah ke teal, ikan melambat dan masuk ke anemon, muncul teks "Press Space to start break".
4. Istirahat selesai: menunggu Spasi untuk sesi berikutnya (selalu manual).
5. Setelah 4 fokus: istirahat panjang.
6. Kapan saja: Spasi jeda/lanjut, R reset, S lewati, `,` pengaturan.

## 4. Rancangan layar

Palet: latar `#080d14`, oranye `#ff8a3d`, teal `#5fb8b0`, teks redup `#8a97a6`, putih hangat `#f3f4ef`.

### 4.1 Layar utama (landscape, layar penuh)
```
 fokus 2/4 · hari ini 3
 ·            ·                       ·                ·
            ,-----.
        ___/ $$$$ \___                         ·
       <  o  8888 BB  >===
        ‾‾‾\ 0000 /‾‾‾          24:31   (redup, besar)
            `-----'              FOKUS

   ·                        ,|, \|/ ,|, \|/  (anemon)
```
- Adegan memenuhi layar. Timer di tengah-bawah atau pojok kanan bawah (bisa dipilih).
- Kontrol dan petunjuk keyboard hanya muncul saat mouse bergerak atau tombol ditekan, lalu memudar.

### 4.2 Istirahat
- Aksen teal, ikan lambat dan berhenti di anemon, teks "ISTIRAHAT".

### 4.3 Pengaturan (panel overlay, `,`)
- Durasi tiga fase, FPS, kurangi gerakan. (Otomatis lanjut, suara, dan posisi timer ditunda.)

### 4.4 Statistik
- Fase 1 hanya hitungan sesi hari ini. Statistik 7 hari menyusul.

## 5. Perilaku adegan
- Ikan berenang bebas dengan gerak halus. Frekuensi ekor naik sedikit saat fokus, turun saat istirahat.
- Jeda: ikan melayang pelan, gelembung berhenti.
- Fase selesai: ikan berputar sekali, lalu pindah ke anemon (istirahat) atau keluar lagi (fokus).
- Plankton/gelembung mengambang sebagai latar.

## 6. Rencana teknis

### Stack
- HTML + CSS + JavaScript murni (TypeScript opsional), tanpa framework berat.
- `<canvas>` 2D menggambar grid karakter monospace (bukan DOM per karakter).
- PWA ringan (manifest + service worker) supaya bisa dipasang/offline dan siap untuk TWA nanti. TWA sendiri bukan bagian Fase 1.

### Modul
- `timer/` — mesin status (fokus / istirahat pendek / istirahat panjang / jeda) berbasis timestamp (`Date.now()`), bukan hitungan interval.
- `scene/` — simulasi ikan dan anemon (badan sebagai kurva yang dibengkokkan gelombang sinus), rasterisasi ke grid, pemetaan kepadatan ke karakter (` .:-=+*#%@`) dan warna.
- `ui/` — HUD, timer, kontrol keyboard, panel pengaturan, auto-hide.
- `store/` — `localStorage` (pengaturan, hitungan sesi per hari).
- `audio/` — ditunda (nanti bisa via Web Audio API).
- `display/` — layar penuh, Wake Lock, pencegah burn-in.

### Hal penting
- `requestAnimationFrame` dibatasi ke 30 fps, turun lagi saat jeda. Saat tab tersembunyi, animasi berhenti tapi timer tetap benar dari timestamp.
- Monitor kedua: jendela yang tidak sedang fokus bisa diturunkan prioritas timernya oleh browser. Timer berbasis timestamp tetap akurat, tapi bunyi notifikasi akan diuji di kondisi ini.
- Grid menyesuaikan ukuran layar dan devicePixelRatio, cocok untuk 1080p sampai 4K.
- Pencegah burn-in: geser posisi timer beberapa piksel tiap beberapa menit.

### Struktur folder (usulan)
```
/workspace/pomodoro/
  RENCANA.md
  index.html
  manifest.webmanifest
  src/ timer/ scene/ ui/ store/ audio/ display/
  tests/
```

### Pengujian
- Unit test mesin timer (transisi fase, jeda, siklus 4 sesi, akurasi setelah throttle).
- Uji manual: layar penuh di monitor kedua, berjalan 1–2 jam untuk cek CPU/memori, 1080p dan 4K.

## 7. Tahapan kerja (Fase 1)
1. **Prototipe adegan** — ✅ selesai sebagai **port JavaScript dari ASCII Lab** (MIT, atribusi di `LICENSE-ascii-lab.txt` dan header tiap berkas di `src/scene/`). (Versi buatan sendiri yang lebih sederhana sudah dihapus dari repo.)
2. **Mesin timer** — ✅ selesai (`src/timer/timer.js`, 13 tes lolos dengan `node --test tests/`).
3. **Integrasi** — ✅ selesai: layar setup, angka besar, kontrol keyboard, peredupan cahaya per fase (tanpa bunyi).
4. **Layar kedua** — ✅ selesai: layar penuh (`F`), kursor dan petunjuk menghilang saat diam, Screen Wake Lock (aktif selama layar sesi tampil; perlu https atau localhost), blok timer bergeser pelan (±5 kolom / ±2 baris, periode 10–17 menit) untuk mencegah burn-in, mode hemat `E` (15 fps). Uji stabilitas: 6000 frame (±2 menit waktu adegan) memori datar di 5,7 MB tanpa NaN, dan posisi ikan setelah 8 jam loop identik dengan awal. Belum diuji di monitor sungguhan berjam-jam.
5. **Polesan** — ✅ PWA ringan dan penyesuaian mobile selesai (lihat 0b). Belum: uji berjam-jam di monitor asli, uji di perangkat sungguhan (iOS/Android).

## 8. Di luar cakupan (ditunda)
TWA/aplikasi Android, tampilan ponsel/portrait, sinkronisasi akun, statistik lanjutan, label tugas, banyak tema/hewan.

## 9. Keputusan (sudah dijawab)
1. Bahasa antarmuka: **Inggris saja**.
2. Posisi timer: **tengah** (sementara; opsi posisi lain menyusul).
3. Bunyi: **tidak ada untuk sekarang** (modul `audio/` ditunda, pergantian fase hanya visual).
4. Setelah fase selesai: **tunggu tombol** (tidak otomatis lanjut).

Dampak ke rencana: pengaturan otomatis-lanjut, volume, dan posisi timer dikeluarkan dari Fase 1. Karena tidak ada bunyi, pergantian fase harus jelas secara visual (perubahan warna aksen, ikan masuk anemon, teks "Press Space to start break/focus" berkedip pelan).

## 10. Catatan lisensi
Hanya gaya yang jadi inspirasi. Semua kode, bentuk ikan, dan fungsi gerak ditulis sendiri. Cek lisensi repo referensi sebelum rilis publik.
