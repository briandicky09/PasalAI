from datetime import UTC, date, datetime
from typing import Any

STARTER_REGULATIONS: list[dict[str, Any]] = [
    {
        "title": "Undang-Undang Nomor 27 Tahun 2022 tentang Pelindungan Data Pribadi",
        "number": "27",
        "year": 2022,
        "regulation_type": "UU",
        "issuing_body": "Pemerintah Republik Indonesia & DPR RI",
        "category": "Privasi & Keamanan Data",
        "enacted_date": date(2022, 10, 17),
        "promulgated_date": date(2022, 10, 17),
        "status": "ACTIVE",
        "official_source": "JDIH BPK / Lembaran Negara RI Tahun 2022 Nomor 196",
        "source_url": "https://peraturan.bpk.go.id/Details/229798/uu-no-27-tahun-2022",
        "summary": (
            "Mengatur hak subjek data pribadi, dasar pemrosesan data yang sah, kewajiban "
            "pengendali dan prosesor data, pelaporan insiden kebocoran data 3x24 jam, "
            "serta sanksi administratif dan pidana."
        ),
        "key_articles": [
            {
                "article": "Pasal 20 ayat (2)",
                "topic": "Dasar Pemrosesan Data Pribadi",
                "obligation": (
                    "Pengendali Data Pribadi wajib memiliki dasar pemrosesan yang sah "
                    "(persetujuan eksplisit, perjanjian, kewajiban hukum, atau kepentingan sah)."
                ),
                "keywords": ["persetujuan", "pemrosesan data", "data pribadi", "subjek data"],
            },
            {
                "article": "Pasal 35 & Pasal 39",
                "topic": "Keamanan & Pencegahan Akses Tidak Sah",
                "obligation": (
                    "Wajib melindungi dan memastikan keamanan Data Pribadi dengan langkah "
                    "teknis dan organisasional guna mencegah akses atau pengungkapan tidak sah."
                ),
                "keywords": ["keamanan data", "enkripsi", "akses tidak sah", "perlindungan"],
            },
            {
                "article": "Pasal 46 ayat (1)",
                "topic": "Notifikasi Kegagalan Pelindungan Data",
                "obligation": (
                    "Dalam hal terjadi kegagalan pelindungan Data Pribadi, Pengendali wajib "
                    "menyampaikan pemberitahuan tertulis paling lambat 3x24 jam."
                ),
                "keywords": ["kebocoran data", "3x24 jam", "insiden", "pemberitahuan tertulis"],
            },
        ],
        "related_numbers": ["PP 71/2019"],
        "changes": [
            {
                "change_type": "NEW",
                "verification_status": "VERIFIED",
                "title": "Berlakunya Masa Penyesuaian Penuh UU PDP (Oktober 2024)",
                "summary": (
                    "Sesuai Pasal 74 UU 27/2022, pengendali dan prosesor data pribadi wajib "
                    "menyesuaikan ketentuan pemrosesan data paling lama 2 tahun sejak diundangkan."
                ),
                "affected_articles": ["Pasal 74", "Pasal 20", "Pasal 46"],
                "target_regulation_ref": "UU No. 27 Tahun 2022",
                "source_url": "https://peraturan.bpk.go.id/Details/229798/uu-no-27-tahun-2022",
                "effective_date": date(2024, 10, 17),
            }
        ],
    },
    {
        "title": "Undang-Undang Nomor 6 Tahun 2023 tentang Penetapan Perppu Cipta Kerja",
        "number": "6",
        "year": 2023,
        "regulation_type": "UU",
        "issuing_body": "Pemerintah Republik Indonesia & DPR RI",
        "category": "Ketenagakerjaan",
        "enacted_date": date(2023, 3, 31),
        "promulgated_date": date(2023, 3, 31),
        "status": "AMENDED",
        "official_source": "JDIH BPK / Lembaran Negara RI Tahun 2023 Nomor 41",
        "source_url": "https://peraturan.bpk.go.id/Details/246523/uu-no-6-tahun-2023",
        "summary": (
            "Menetapkan Perppu 2/2022 menjadi Undang-Undang, termasuk klaster perubahan "
            "ketentuan UU 13/2003 Ketenagakerjaan mengenai PKWT, alih daya, waktu kerja, "
            "cuti, pengupahan, dan pemutusan hubungan kerja."
        ),
        "key_articles": [
            {
                "article": "Pasal 81 angka 15 (mengubah Pasal 59 UU 13/2003)",
                "topic": "Perjanjian Kerja Waktu Tertentu (PKWT)",
                "obligation": (
                    "PKWT didasarkan atas jangka waktu atau selesainya pekerjaan tertentu dan "
                    "tidak dapat diadakan untuk pekerjaan bersifat tetap."
                ),
                "keywords": ["pkwt", "kontrak kerja", "pekerjaan tetap", "jangka waktu"],
            },
            {
                "article": "Pasal 81 angka 23 (mengubah Pasal 79 UU 13/2003)",
                "topic": "Waktu Istirahat dan Cuti Tahunan",
                "obligation": (
                    "Cuti tahunan diberikan paling sedikit 12 hari kerja setelah pekerja "
                    "bekerja selama 12 bulan secara terus-menerus."
                ),
                "keywords": ["cuti tahunan", "12 hari", "waktu istirahat", "12 bulan"],
            },
        ],
        "related_numbers": ["PP 35/2021", "PP 36/2021", "UU 13/2003"],
        "changes": [
            {
                "change_type": "AMENDED",
                "verification_status": "VERIFIED",
                "title": "Mengubah Sebagian Ketentuan Klaster Ketenagakerjaan (UU 13/2003)",
                "summary": (
                    "Ketentuan PKWT, alih daya, lembur, dan PHK pada UU 13/2003 diubah dan "
                    "diperinci pelaksanaannya dalam PP 35/2021 dan PP 36/2021."
                ),
                "affected_articles": ["Pasal 59", "Pasal 64", "Pasal 79", "Pasal 156"],
                "target_regulation_ref": "UU No. 13 Tahun 2003",
                "source_url": "https://peraturan.bpk.go.id/Details/246523/uu-no-6-tahun-2023",
                "effective_date": date(2023, 3, 31),
            }
        ],
    },
    {
        "title": (
            "Peraturan Pemerintah Nomor 35 Tahun 2021 tentang PKWT, Alih Daya, Waktu Kerja & PHK"
        ),
        "number": "35",
        "year": 2021,
        "regulation_type": "PP",
        "issuing_body": "Presiden Republik Indonesia",
        "category": "Ketenagakerjaan",
        "enacted_date": date(2021, 2, 2),
        "promulgated_date": date(2021, 2, 2),
        "status": "ACTIVE",
        "official_source": "JDIH BPK / Lembaran Negara RI Tahun 2021 Nomor 45",
        "source_url": "https://peraturan.bpk.go.id/Details/161904/pp-no-35-tahun-2021",
        "summary": (
            "Aturan pelaksana ketenagakerjaan mengenai batas maksimal jangka waktu PKWT 5 tahun, "
            "uang kompensasi berakhirnya PKWT, tarif upah lembur (1,5x jam pertama dan 2x jam "
            "berikutnya), serta rincian alasan dan perhitungan pesangon PHK."
        ),
        "key_articles": [
            {
                "article": "Pasal 8 & Pasal 15",
                "topic": "Batas Jangka Waktu & Uang Kompensasi PKWT",
                "obligation": (
                    "PKWT jangka waktu paling lama 5 tahun beserta perpanjangan; pengusaha "
                    "wajib memberi uang kompensasi saat masa PKWT berakhir."
                ),
                "keywords": ["kompensasi", "pkwt", "5 tahun", "perpanjangan"],
            },
            {
                "article": "Pasal 26 & Pasal 31",
                "topic": "Waktu Kerja Lembur & Tarif Upah Lembur",
                "obligation": (
                    "Kerja lembur maksimal 4 jam/hari dan 18 jam/minggu dengan persetujuan "
                    "pekerja; upah lembur hari kerja 1,5x jam ke-1 dan 2x jam berikutnya."
                ),
                "keywords": ["lembur", "upah lembur", "1,5", "18 jam"],
            },
        ],
        "related_numbers": ["UU 6/2023", "PP 36/2021"],
        "changes": [
            {
                "change_type": "NEW",
                "verification_status": "VERIFIED",
                "title": "Pemberlakuan Tarif Lembur & Uang Kompensasi PKWT",
                "summary": (
                    "Menetapkan kewajiban uang kompensasi berakhirnya PKWT dan memperluas "
                    "batas kerja lembur harian/mingguan dibanding aturan sebelumnya."
                ),
                "affected_articles": ["Pasal 8", "Pasal 15", "Pasal 26", "Pasal 31"],
                "target_regulation_ref": "Kepmenakertrans 102/2004",
                "source_url": "https://peraturan.bpk.go.id/Details/161904/pp-no-35-tahun-2021",
                "effective_date": date(2021, 2, 2),
            }
        ],
    },
    {
        "title": "Peraturan Pemerintah Nomor 36 Tahun 2021 tentang Pengupahan",
        "number": "36",
        "year": 2021,
        "regulation_type": "PP",
        "issuing_body": "Presiden Republik Indonesia",
        "category": "Ketenagakerjaan & Pengupahan",
        "enacted_date": date(2021, 2, 2),
        "promulgated_date": date(2021, 2, 2),
        "status": "AMENDED",
        "official_source": "JDIH BPK / Lembaran Negara RI Tahun 2021 Nomor 46",
        "source_url": "https://peraturan.bpk.go.id/Details/161905/pp-no-36-tahun-2021",
        "summary": (
            "Mengatur komponen upah, struktur dan skala upah, kebijakan upah minimum provinsi/"
            "kabupaten, pembayaran upah tepat waktu, dan pemotongan upah yang sah."
        ),
        "key_articles": [
            {
                "article": "Pasal 21",
                "topic": "Struktur dan Skala Upah",
                "obligation": (
                    "Pengusaha wajib menyusun dan menerapkan struktur dan skala upah di "
                    "perusahaan serta memberitahukannya kepada seluruh pekerja."
                ),
                "keywords": ["struktur upah", "skala upah", "gaji", "pengupahan"],
            },
            {
                "article": "Pasal 55",
                "topic": "Batas Pemotongan Upah",
                "obligation": (
                    "Jumlah keseluruhan pemotongan upah (denda, ganti rugi, uang muka) paling "
                    "banyak 50% dari setiap pembayaran upah yang diterima pekerja."
                ),
                "keywords": ["potongan upah", "denda", "ganti rugi", "50%"],
            },
        ],
        "related_numbers": ["PP 51/2023", "PP 35/2021"],
        "changes": [
            {
                "change_type": "AMENDED",
                "verification_status": "VERIFIED",
                "title": "Sebagian Rumus Upah Minimum Diubah oleh PP Nomor 51 Tahun 2023",
                "summary": (
                    "PP 51/2023 menyesuaikan formula perhitungan upah minimum provinsi dan "
                    "kabupaten/kota pada beberapa pasal dalam PP 36/2021."
                ),
                "affected_articles": ["Pasal 26", "Pasal 27", "Pasal 34"],
                "target_regulation_ref": "PP No. 51 Tahun 2023",
                "source_url": "https://peraturan.bpk.go.id/Details/161905/pp-no-36-tahun-2021",
                "effective_date": date(2023, 11, 10),
            }
        ],
    },
    {
        "title": "Peraturan Pemerintah Nomor 71 Tahun 2019 tentang PSTE",
        "number": "71",
        "year": 2019,
        "regulation_type": "PP",
        "issuing_body": "Presiden Republik Indonesia",
        "category": "Teknologi Informasi & Kepatuhan Digital",
        "enacted_date": date(2019, 10, 10),
        "promulgated_date": date(2019, 10, 10),
        "status": "ACTIVE",
        "official_source": "JDIH BPK / Lembaran Negara RI Tahun 2019 Nomor 185",
        "source_url": "https://peraturan.bpk.go.id/Details/122030/pp-no-71-tahun-2019",
        "summary": (
            "Mengatur penyelenggaraan sistem dan transaksi elektronik lingkup publik dan "
            "privat, audit jejak elektronik, penempatan pusat data, dan keandalan sistem."
        ),
        "key_articles": [
            {
                "article": "Pasal 14 & Pasal 15",
                "topic": "Prinsip Kehati-hatian Sistem Elektronik & Audit Trail",
                "obligation": (
                    "Penyelenggara Sistem Elektronik wajib menyediakan rekam jejak audit "
                    "(audit trail) atas seluruh aktivitas sistem untuk pengawasan dan penegakan."
                ),
                "keywords": ["sistem elektronik", "audit trail", "rekam jejak", "log"],
            }
        ],
        "related_numbers": ["UU 27/2022"],
        "changes": [
            {
                "change_type": "REPLACED",
                "verification_status": "VERIFIED",
                "title": "Mencabut PP Nomor 82 Tahun 2012",
                "summary": (
                    "PP 71/2019 mencabut PP 82/2012 dan memperjelas klasifikasi PSE Lingkup "
                    "Publik vs Lingkup Privat."
                ),
                "affected_articles": ["Pasal 2", "Pasal 20", "Pasal 100"],
                "target_regulation_ref": "PP No. 82 Tahun 2012",
                "source_url": "https://peraturan.bpk.go.id/Details/122030/pp-no-71-tahun-2019",
                "effective_date": date(2019, 10, 10),
            }
        ],
    },
    {
        "title": "Permenaker Nomor 5 Tahun 2018 tentang K3 Lingkungan Kerja",
        "number": "5",
        "year": 2018,
        "regulation_type": "PERMEN",
        "issuing_body": "Kementerian Ketenagakerjaan RI",
        "category": "Keselamatan & Kesehatan Kerja (K3)",
        "enacted_date": date(2018, 4, 27),
        "promulgated_date": date(2018, 4, 27),
        "status": "ACTIVE",
        "official_source": "JDIH Kemnaker / Berita Negara RI Tahun 2018 Nomor 567",
        "source_url": "https://peraturan.bpk.go.id/Details/144920/permenaker-no-5-tahun-2018",
        "summary": (
            "Standar keselamatan dan kesehatan kerja lingkungan kerja meliputi nilai ambang "
            "batas faktor fisika, kimia, biologi, ergonomi, serta psikologi kerja."
        ),
        "key_articles": [
            {
                "article": "Pasal 2 & Pasal 5",
                "topic": "Pengukuran & Pengendalian Lingkungan Kerja",
                "obligation": (
                    "Pengusaha dan/atau pengurus wajib melaksanakan syarat K3 lingkungan kerja "
                    "termasuk pengukuran berkala pencahayaan, kebisingan, ergonomi, dan sanitasi."
                ),
                "keywords": ["k3", "keselamatan kerja", "lingkungan kerja", "ergonomi"],
            }
        ],
        "related_numbers": ["UU 1/1970"],
        "changes": [
            {
                "change_type": "NEW",
                "verification_status": "VERIFIED",
                "title": "Integrasi Ergonomi & Psikologi Kerja dalam Standar K3",
                "summary": (
                    "Menggantikan PMP 7/1964 dan Permenakertrans 13/2011 dengan memasukkan "
                    "standar faktor ergonomi dan psikologi di tempat kerja."
                ),
                "affected_articles": ["Pasal 2", "Pasal 23", "Pasal 24"],
                "target_regulation_ref": "Permenakertrans 13/2011",
                "source_url": "https://peraturan.bpk.go.id/Details/144920/permenaker-no-5-tahun-2018",
                "effective_date": date(2018, 4, 27),
            }
        ],
    },
]


def default_catalog_verified_at() -> datetime:
    return datetime(2026, 12, 7, 0, 0, tzinfo=UTC)
