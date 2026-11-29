from pathlib import Path

from app.modules.demo.seed import DemoDocumentSpec, build_deterministic_demo_pdf

EVAL_CORPUS_DOCUMENTS: tuple[DemoDocumentSpec, ...] = (
    DemoDocumentSpec(
        title="Pedoman Internal Pelindungan Data Pribadi (PDP-EVAL-2026)",
        filename="eval-doc-01-pelindungan-data.pdf",
        category="Regulasi Internal",
        document_number="PDP-EVAL-2026",
        document_year=2026,
        pages=(
            (
                "PEDOMAN INTERNAL PELINDUNGAN DATA PRIBADI\n"
                "NOMOR: PDP-EVAL-2026\n\n"
                "BAB I\n"
                "KETENTUAN UMUM DAN JENIS DATA\n\n"
                "Pasal 1\n"
                "(1) Data Pribadi adalah setiap data tentang orang perseorangan yang "
                "teridentifikasi atau dapat diidentifikasi secara tersendiri maupun melalui "
                "penggabungan dengan informasi lain dalam sistem perusahaan.\n"
                "(2) Data Pribadi Umum mencakup nama lengkap, nomor telepon kantor, alamat "
                "surat elektronik kerja, dan jabatan struktural.\n\n"
                "Pasal 2\n"
                "Data Pribadi Spesifik meliputi data kesehatan karyawan, data biometrik absensi, "
                "catatan keuangan pribadi, serta nomor identitas kependudukan yang tersimpan "
                "di repositori sumber daya manusia.\n\n"
                "Pasal 3\n"
                "Prinsip pemrosesan data mewajibkan pengumpulan secara terbatas, transparan, "
                "akurat, dan dilindungi enkripsi AES-256 selama penyimpanan maupun transmisi."
            ),
            (
                "BAB II\n"
                "PERSETUJUAN DAN HAK SUBJEK DATA\n\n"
                "Pasal 4\n"
                "Setiap pemrosesan Data Pribadi Spesifik wajib memperoleh persetujuan tertulis "
                "atau persetujuan elektronik yang tercatat dari Subjek Data sebelum pemrosesan "
                "dimulai.\n\n"
                "Pasal 5\n"
                "(1) Subjek Data berhak mengajukan permintaan perbaikan data yang tidak akurat "
                "kepada Petugas Pelindungan Data Internal.\n"
                "(2) Permintaan perbaikan atau pembaruan data wajib diselesaikan paling lambat "
                "3 (tiga) hari kerja sejak permohonan lengkap diterima.\n\n"
                "Pasal 6\n"
                "Permintaan penarikan persetujuan dan penghapusan data di luar kewajiban "
                "retensi hukum diselesaikan paling lambat 14 (empat belas) hari kalender dengan "
                "berita acara."
            ),
            (
                "BAB III\n"
                "INSIDEN KEBOCORAN DATA DAN PENANGANANNYA\n\n"
                "Pasal 7\n"
                "Apabila terjadi kegagalan pelindungan data atau akses ilegal, Tim Respons "
                "Insiden wajib mengisolasi sistem terdampak dalam waktu maksimal 2 (dua) jam "
                "setelah deteksi.\n\n"
                "Pasal 8\n"
                "(1) Pengendali Data Internal wajib menyampaikan laporan pemberitahuan tertulis "
                "paling lambat 3 x 24 jam (tiga kali dua puluh empat jam) kepada Subjek Data "
                "terdampak dan Komite Tata Kelola Kepatuhan.\n"
                "(2) Pemberitahuan tertulis sebagaimana dimaksud pada ayat (1) paling sedikit "
                "memuat jenis data yang terungkap, waktu serta cara terjadinya insiden, dan "
                "langkah pemulihan yang telah dilakukan.\n\n"
                "Pasal 9\n"
                "Evaluasi pasca-insiden dan uji ketahanan sistem wajib dilaksanakan paling "
                "lambat 10 (sepuluh) hari kerja setelah insiden dinyatakan terkendali."
            ),
            (
                "BAB IV\n"
                "TRANSFER DATA LINTAS BATAS DAN SANKSI INTERNAL\n\n"
                "Pasal 10\n"
                "Transfer data pribadi ke server luar negeri hanya diizinkan setelah verifikasi "
                "tingkat keamanan setara oleh Petugas Pelindungan Data dan persetujuan "
                "tertulis Direktur Kepatuhan.\n\n"
                "Pasal 11\n"
                "Karyawan dilarang mengunggah dokumen berisi Data Pribadi Spesifik ke layanan AI "
                "publik di luar platform resmi PasalAI.\n\n"
                "Pasal 12\n"
                "Pelanggaran terhadap ketentuan penyimpanan atau transfer data dikenai sanksi "
                "administratif berupa surat peringatan tertulis hingga pencabutan hak akses "
                "sistem."
            ),
        ),
    ),
    DemoDocumentSpec(
        title="SOP Tata Kelola Arsip, Hak Akses & Audit Kepatuhan (SOP-ARSIP-2026)",
        filename="eval-doc-02-arsip-kepatuhan.pdf",
        category="SOP",
        document_number="SOP-ARSIP-2026",
        document_year=2026,
        pages=(
            (
                "STANDAR OPERASIONAL PROSEDUR TATA KELOLA ARSIP DAN HAK AKSES\n"
                "NOMOR: SOP-ARSIP-2026\n\n"
                "BAB I\n"
                "KLASIFIKASI ARSIP DOKUMEN\n\n"
                "Pasal 1\n"
                "Dokumen operasional perusahaan dibagi menjadi tiga tingkat klasifikasi, yaitu "
                "Terbuka Internal, Terbatas Tim, dan Rahasia Kepatuhan.\n\n"
                "Pasal 2\n"
                "Dokumen bertanda Rahasia Kepatuhan wajib disimpan pada ruang kerja organisasi "
                "khusus dan dilarang dimasukkan ke dalam ruang kerja demo publik.\n\n"
                "Pasal 3\n"
                "Setiap berkas PDF yang diunggah ke sistem maksimal berukuran 25 MB dan "
                "maksimal berjumlah 300 halaman per dokumen."
            ),
            (
                "BAB II\n"
                "MASA RETENSI DAN PENYIMPANAN ARSIP\n\n"
                "Pasal 4\n"
                "Arsip operasional harian umum dan risalah rapat rutin disimpan selama minimal "
                "3 (tiga) tahun kalender sejak tanggal pengesahan.\n\n"
                "Pasal 5\n"
                "(1) Catatan aktivitas kepatuhan, log akses dokumen, dan jejak audit sistem wajib "
                "disimpan sekurang-kurangnya 5 (lima) tahun kalender pada penyimpanan yang "
                "tidak dapat diubah oleh pengguna biasa.\n"
                "(2) Selama masa simpan 5 tahun tersebut, catatan audit hanya dapat dibaca "
                "oleh Pemilik ruang kerja, Admin ruang kerja, dan Admin Utama platform.\n\n"
                "Pasal 6\n"
                "Kontrak kerja sama strategis, akta perjanjian vendor jangka panjang, dan "
                "dokumen legal bernilai tinggi wajib disimpan selama 10 (sepuluh) tahun setelah "
                "masa kontrak berakhir."
            ),
            (
                "BAB III\n"
                "WEWENANG PERAN DALAM RUANG KERJA\n\n"
                "Pasal 7\n"
                "(1) Pemilik Ruang Kerja (Workspace Owner) memegang kendali penuh atas "
                "perubahan nama ruang kerja, pengelolaan anggota, penghapusan ruang kerja "
                "organisasi, serta pengunggahan dan penghapusan dokumen.\n"
                "(2) Admin Ruang Kerja (Workspace Admin) berwenang mengundang anggota baru, "
                "mengubah peran antara Anggota dan Admin, memperbarui metadata dokumen, dan "
                "menghapus dokumen.\n\n"
                "Pasal 8\n"
                "Admin Ruang Kerja dilarang keras menurunkan peran, mengubah peran, atau "
                "mengeluarkan Pemilik Ruang Kerja dari ruang kerjanya.\n\n"
                "Pasal 9\n"
                "Anggota Ruang Kerja (Workspace Member) berhak mengunggah dokumen PDF, membaca "
                "dokumen, dan bertanya kepada Asisten AI, tetapi tidak diizinkan menghapus "
                "dokumen bersama maupun mengundang anggota baru.\n\n"
                "Pasal 10\n"
                "Pada Ruang Kerja Pribadi (Personal Workspace), fitur undangan anggota baru "
                "dinonaktifkan secara permanen."
            ),
            (
                "BAB IV\n"
                "PEMERIKSAAN BERKALA DAN PENGHAPUSAN ARSIP\n\n"
                "Pasal 11\n"
                "Audit kesesuaian izin akses ruang kerja organisasi wajib dilakukan setiap "
                "6 (enam) bulan sekali oleh Admin Ruang Kerja bersama Pemilik Ruang Kerja.\n\n"
                "Pasal 12\n"
                "Dokumen yang gagal diproses pada antrean ingesti hanya dapat diulang prosesnya "
                "oleh Admin Ruang Kerja, Pemilik Ruang Kerja, pengunggah dokumen asli, atau "
                "Operator Layanan.\n\n"
                "Pasal 13\n"
                "Penghapusan dokumen menggunakan mekanisme soft-delete sehingga referensi audit "
                "log penghapusan tetap tercatat di basis data kepatuhan.\n\n"
                "Pasal 14\n"
                "Setiap penghapusan arsip yang melewati masa retensi wajib mendapat persetujuan "
                "tertulis dua pihak, yaitu Pemilik Ruang Kerja dan Koordinator Arsip."
            ),
        ),
    ),
    DemoDocumentSpec(
        title="Kebijakan Pengadaan & Manajemen Risiko Vendor (KEB-VND-2026)",
        filename="eval-doc-03-pengadaan-vendor.pdf",
        category="Kebijakan Pengadaan",
        document_number="KEB-VND-2026",
        document_year=2026,
        pages=(
            (
                "KEBIJAKAN PENGADAAN DAN MANAJEMEN RISIKO VENDOR\n"
                "NOMOR: KEB-VND-2026\n\n"
                "BAB I\n"
                "SELEKSI DAN UJI TUNTAS VENDOR\n\n"
                "Pasal 1\n"
                "Setiap calon vendor teknologi informasi atau pemroses data wajib lolos uji "
                "tuntas keamanan dan legalitas usaha sebelum kontrak ditandatangani.\n\n"
                "Pasal 2\n"
                "Penandatanganan Perjanjian Kerahasiaan (NDA) wajib diselesaikan paling lambat "
                "sebelum vendor menerima spesifikasi sistem atau data uji apa pun.\n\n"
                "Pasal 3\n"
                "Pengadaan bernilai di atas Rp250.000.000 (dua ratus lima puluh juta rupiah) "
                "wajib memiliki minimal 3 (tiga) penawaran pembanding tertulis dari vendor "
                "berbeda."
            ),
            (
                "BAB II\n"
                "TINGKAT LAYANAN DAN PELAPORAN GANGGUAN VENDOR\n\n"
                "Pasal 4\n"
                "Vendor penyedia layanan inti wajib menjamin ketersediaan layanan bulanan "
                "minimal sebesar 99,5 persen di luar jadwal pemeliharaan terencana.\n\n"
                "Pasal 5\n"
                "(1) Untuk gangguan berstatus Kritis yang menghentikan operasional utama, vendor "
                "wajib memberikan respons awal maksimal dalam 4 (empat) jam.\n"
                "(2) Untuk gangguan berstatus Sedang tanpa penghentian sistem total, vendor "
                "wajib memberikan respons awal maksimal dalam 24 (dua puluh empat) jam.\n\n"
                "Pasal 6\n"
                "Pemeliharaan sistem terencana harus diumumkan oleh vendor sekurang-kurangnya "
                "7 (tujuh) hari kalender sebelum pelaksanaan."
            ),
            (
                "BAB III\n"
                "SUBKONTRAKTOR DAN PENGAKHIRAN KONTRAK\n\n"
                "Pasal 7\n"
                "Vendor dilarang mengalihkan pengelolaan data perusahaan kepada subkontraktor "
                "pihak ketiga tanpa persetujuan tertulis terlebih dahulu dari perusahaan.\n\n"
                "Pasal 8\n"
                "Pengakhiran kontrak sepihak karena kelalaian berulang atau pelanggaran "
                "kerahasiaan dilakukan melalui pemberitahuan tertulis paling lambat "
                "30 (tiga puluh) hari kalender.\n\n"
                "Pasal 9\n"
                "Setelah kontrak berakhir, vendor wajib menghapus seluruh salinan dokumen "
                "perusahaan dan menyerahkan sertifikat pemusnahan data dalam waktu "
                "14 (empat belas) hari kerja.\n\n"
                "Pasal 10\n"
                "Penilaian kinerja vendor dilaksanakan setiap akhir kuartal oleh Tim Pengadaan."
            ),
        ),
    ),
    DemoDocumentSpec(
        title="Standar Operasional Keamanan Sistem & Evaluasi AI (SOP-AI-2026)",
        filename="eval-doc-04-keamanan-ai-operasional.pdf",
        category="SOP Teknis",
        document_number="SOP-AI-2026",
        document_year=2026,
        pages=(
            (
                "STANDAR OPERASIONAL KEAMANAN SISTEM DAN EVALUASI AI\n"
                "NOMOR: SOP-AI-2026\n\n"
                "BAB I\n"
                "PENCARIAN DOKUMEN DAN PENYUSUNAN JAWABAN AI\n\n"
                "Pasal 1\n"
                "Asisten AI PasalAI menggunakan pencarian gabungan yang memadukan pencarian "
                "kata kunci eksak (FTS) dan pencarian makna semantik (Vector), lalu "
                "menggabungkannya dengan metode Reciprocal Rank Fusion (RRF k=60).\n\n"
                "Pasal 2\n"
                "Hasil gabungan RRF sebanyak 20 kandidat disaring ulang oleh modul penyaring "
                "relevansi (reranker) menjadi maksimal 6 sampai 8 potongan dokumen terbaik.\n\n"
                "Pasal 3\n"
                "Sebelum jawaban dibuat, Gerbang Kecukupan Bukti memeriksa apakah tersedia "
                "potongan dokumen yang memenuhi ambang skor minimal; bila bukti tidak "
                "mencukupi, AI wajib menolak menjawab secara jujur tanpa mengarang fakta."
            ),
            (
                "BAB II\n"
                "VERIFIKASI KUTIPAN DAN PERLINDUNGAN PROMPT\n\n"
                "Pasal 4\n"
                "Setiap kalimat klaim pada jawaban AI wajib melewati verifikasi kutipan tiga "
                "lapis, yaitu validasi ID potongan milik ruang kerja, pencocokan nomor halaman "
                "asli, serta pemeriksaan kesesuaian klaim terhadap teks potongan.\n\n"
                "Pasal 5\n"
                "Teks yang berasal dari PDF diperlakukan sebagai data pasif sehingga instruksi "
                "tersembunyi di dalam dokumen tidak boleh mengubah aturan kerja sistem AI.\n\n"
                "Pasal 6\n"
                "Jika seluruh kutipan dalam jawaban gagal verifikasi, status jawaban otomatis "
                "diturunkan menjadi ditolak menjawab (abstained) agar tidak terjadi halusinasi "
                "sumber."
            ),
            (
                "BAB III\n"
                "BATAS AKSES OPERASIONAL DAN AUDIT EVALUASI AI\n\n"
                "Pasal 7\n"
                "(1) Operator Layanan (Platform Operator) hanya berwenang memantau kesehatan "
                "layanan, status antrean dokumen, kode kesalahan sistem, dan mengulang proses "
                "job gagal.\n"
                "(2) Operator Layanan dilarang melihat isi teks dokumen privat maupun isi "
                "percakapan pengguna.\n\n"
                "Pasal 8\n"
                "Admin Utama (Super Admin) memantau penggunaan platform, mengelola pengguna "
                "serta ruang kerja, membaca catatan audit, serta mengakses Inspektur Pencarian "
                "dan Evaluasi AI dengan tetap menjaga kerahasiaan teks ruang kerja privat di "
                "mana ia bukan anggota.\n\n"
                "Pasal 9\n"
                "Pengujian dataset evaluasi emas minimal 40 kasus wajib dijalankan setiap ada "
                "pembaruan pipeline AI atau sekurang-kurangnya satu kali per kuartal untuk "
                "membandingkan performa."
            ),
        ),
    ),
)


def export_eval_corpus_pdfs(output_dir: Path) -> list[Path]:
    """Menyimpan keempat berkas PDF korpus evaluasi ke direktori lokal untuk audit."""
    output_dir.mkdir(parents=True, exist_ok=True)
    paths: list[Path] = []
    for spec in EVAL_CORPUS_DOCUMENTS:
        target = output_dir / spec.filename
        target.write_bytes(build_deterministic_demo_pdf(spec))
        paths.append(target)
    return paths
