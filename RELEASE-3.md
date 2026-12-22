# Terang Literasi • panduan rilis 3A–3E

## Urutan rilis

1. Siapkan snapshot dan uji di salinan database. Jangan menjalankan ulang schema.sql pada produksi. Simpan data lama, termasuk identitas pengguna Supabase Auth. Verifikasi migrasi 001–011. Apabila 008 pernah gagal karena books.published_at, jalankan 008 yang sudah diperbaiki sebelum 012.
2. Pada salinan, jalankan 012 sekali dan 013. Di Cloudflare Pages gunakan branch development untuk pratinjau, npm run build dan dist. Gunakan konfigurasi VITE_SUPABASE_URL dan VITE_SUPABASE_PUBLISHABLE_KEY milik salinan serta konfigurasi Cloudinary. Jangan meletakkan kredensial server di VITE_.
3. Uji akun anggota, pustakawan, admin, superadmin dan kepala desa. Uji tautan lama, pencarian, unggah, kategori, reservasi dan antrean, pengembalian, akun nonaktif, mode offline dan pemulihan buku. Bandingkan ringkasan laporan dengan transaksi. Cetak PDF dan buka Excel. Uji Chrome Android dan desktop.
4. Saat siap rilis, hentikan sementara input petugas. Di produksi jalankan 012 dahulu. Periksa klasifikasi. Format Buku Fisik menjadi fisik, PDF/EPUB menjadi digital kecuali yang sedang dipinjam menjadi keduanya. Tinjau juga buku lama tanpa file. Jangan memindahkan pinjaman yang masih aktif menjadi digital.
5. Merge ke main dan pastikan deployment Cloudflare aktif. Jalankan 013 segera sesudahnya. Langkah ini mencabut akses anonim ke kolom file. Versi lama yang mengambil seluruh kolom akan gagal setelah 013. Jangan kembali ke frontend lama tanpa rencana pemulihan database.
6. Uji kembali katalog publik dan login. Verifikasi pemantau katalog tiap enam jam. Jika gagal hentikan transaksi dan lakukan pemulihan di salinan sebelum mengganti koneksi produksi.

## Batas akses dan penyimpanan

- Detail publik menampilkan metadata. Buku digital dan unduhan di aplikasi memerlukan akun aktif. File yang sebelumnya dibagikan secara publik di Drive atau web lain tetap mengikuti izin host asal. URL publik biasa dapat menggunakan Google Viewer. Izin aplikasi tidak menarik kembali file yang sudah disalin.
- PDF.js dan EPUB.js memerlukan file yang dapat diakses browser. Pratinjau Drive tidak memberikan posisi halaman. Untuk EPUB gunakan host dengan dukungan CORS. Riwayat dan catatan pembaca internal dipisah menurut akun. Gunakan perangkat pribadi untuk mode offline. Sesi offline tersedia dalam tab yang sebelumnya masuk. Catatan lokal disinkronkan ketika buku dibuka kembali secara online.
- Reservasi dan pinjaman aktif bersama maksimal tiga. Masa pinjam 14 hari saat penyerahan. Perpanjangan 7 hari sekali, tanpa denda. Pengingat di halaman pinjaman. Tanpa notifikasi WA otomatis.
- Sampah tidak dihapus permanen oleh sistem. Setelah 30 hari, pengelola meninjau buku, riwayat pinjaman dan cadangan sebelum penghapusan. Riwayat petugas mulai saat migrasi. Grafik kunjungan menghitung kunjungan beranda per sesi tab, bukan jumlah individu unik.
- Untuk CSV gunakan nilai medium digital, physical atau both. Kode buku permanen adalah UUID pada kolom id. CSV impor dibatasi 1000 baris per batch.

## Backup Google Drive

Workflow backup.yml hanya berjalan di main pukul 01.23 WIB, atau manual. Tujuan folder Lasem Sidayu / Backup-Terang-Literasi-v1. Tujuh unggahan harian, empat mingguan pada Minggu, dua belas bulanan pada tanggal 1. Hanya arsip bertanda lasem- di subfolder terkelola yang dipindahkan ke sampah saat rotasi.

Siapkan tiga Actions secrets secara privat di Settings → Secrets and variables → Actions. Jangan menempelkan nilainya di chat, PR atau berkas repository.

- LASEM_DATABASE_URL — URI PostgreSQL dari Supabase, koneksi session pooler dengan akses baca yang mencakup seluruh tabel public. Gunakan SSL. Ini bukan API key.
- LASEM_AGE_RECIPIENT — kunci publik age1… dari age-keygen. Simpan kunci privat terpisah secara offline. Tanpa kunci privat cadangan tidak dapat dibuka.
- LASEM_RCLONE_CONFIG — isi konfigurasi rclone dengan satu remote Google Drive bernama lasem. Gunakan akun khusus yang hanya memiliki akses folder tujuan dan token OAuth yang dapat diperbarui. Folder tujuan diatur melalui root_folder_id oleh workflow.

Setelah merge, jalankan manual, cek hasil di Drive, unduh satu salinan, lalu uji pemulihan. Backup hanya skema public beserta datanya. Tidak termasuk Supabase Auth, file Storage, PDF Drive dan gambar Cloudinary. Simpan backup Auth dan aset melalui mekanisme penyedia masing-masing. Jangan menganggap snapshot ini sebagai salinan penuh seluruh layanan.

## Uji pemulihan

Di mesin tepercaya dengan age dan klien PostgreSQL yang sesuai, gunakan direktori privat sementara. Ganti nama arsip dengan file yang diuji.

```sh
age -d -i private-key.txt -o sample.dump lasem-YYYYMMDD-HHMMSS.dump.age
pg_restore --list sample.dump
pg_restore --exit-on-error --single-transaction --no-owner --dbname="$EMPTY_TEST_DATABASE_URL" sample.dump
```

Gunakan target pengujian terisolasi dengan peran, fungsi dan pengguna Auth yang sesuai serta skema public kosong. Jangan arahkan perintah ini ke database aktif. Verifikasi jumlah buku, kategori, anggota, reservasi, transaksi, fungsi dan izin sebelum melanjutkan. Hapus salinan plaintext sementara setelah verifikasi. Workflow database.yml juga menguji pemulihan data contoh pada PostgreSQL kosong di CI.
