# wa-chatnow — Alat Saku Link WA UMKM Indonesia

Situs statis ringan yang berjalan **100% di browser** untuk membantu pelaku UMKM Indonesia membuat tautan resmi WhatsApp (`wa.me`), menyusun pesan pembuka dengan pratinjau langsung, dan mengunduh kartu QR siap cetak tanpa login, tanpa server, dan tanpa tracker.

## Fitur Utama

- **Normalisasi nomor WA Indonesia otomatis (`+62`):** menerima `0812-3456-7890`, `+62 812 3456 7890`, `62812...`, `812...`, hingga teks campur hasil salinan chat (mis. `"Hubungi Bu Sari 0812.3456.7890 WA"`), dilengkapi tombol **Tempel** satu ketukan dan validasi real-time.
- **Pesan pembuka & template UMKM:** 5 pilihan cepat (*Kosong*, *Order Barang*, *Tanya Harga*, *Booking Jasa*, *Komplain*), tombol format mini **B / I / S** (`*tebal*`, `_miring_`, `~coret~`), serta pratinjau gelembung chat WhatsApp secara langsung.
- **Tautan otomatis & sekali ketuk:** tautan resmi `https://wa.me/<nomor>?text=...` langsung terbentuk saat nomor valid dengan encoding aman, tombol utama **Salin Link** (*Tersalin ✓*), serta tombol pendamping **Buka WA** dan **QR Siap Cetak**.
- **Kartu QR siap cetak tanpa watermark:** encoder QR murni JavaScript (ISO/IEC 18004) di dalam browser tanpa CDN luar, menghasilkan poster/stiker PNG `1080×1350 px` dengan nama toko opsional, judul ajakan, dan nomor cadangan.
- **Riwayat lokal:** menyimpan hingga 5 tautan terakhir di `localStorage` perangkat Anda untuk disalin ulang cepat, disertai tombol **Hapus Riwayat**.

## Menjalankan Secara Lokal

Tidak memerlukan dependensi eksternal maupun langkah build. Node.js (`>= 20`) hanya dipakai untuk server statis lokal dan unit test.

```bash
# Jalankan pratinjau lokal di http://127.0.0.1:4173
npm run dev

# Jalankan seluruh unit test otomatis
npm test
```

## Deploy ke Static Hosting (Gratis)

Karena seluruh aplikasi bersifat statis murni dari root repositori (`index.html`, `favicon.svg`, dan folder `src/`):

- **Cloudflare Pages:** hubungkan repositori, kosongkan *Build command*, dan atur *Build output directory* ke `.` (root).
- **GitHub Pages:** buka **Settings → Pages**, pilih sumber **Deploy from a branch**, lalu pilih branch `main` dengan folder `/ (root)`.

## Privasi & Batasan

- **Privasi:** seluruh pemrosesan nomor, teks pesan, gambar QR, dan riwayat terjadi sepenuhnya di perangkat pengguna. Tidak ada data yang dikirim ke server mana pun dan tidak ada aset/skrip dari CDN pihak ketiga.
- **Batasan:** aplikasi ini **bukan** WhatsApp API, bukan bot, dan tidak mengirim pesan otomatis. Tautan yang dihasilkan adalah tautan resmi Click-to-Chat `wa.me` sehingga pengiriman pesan tetap dilakukan manual oleh pengguna di aplikasi WhatsApp resmi.

## Lisensi

[MIT](LICENSE)
