# Evaluasi RAG & Golden Dataset PasalAI (Phase 6)

Direktori `/eval` berisi korpus dokumen uji resmi, **40 kasus evaluasi emas (`golden_dataset_v1.json`)**, dan runner evaluasi repeatable untuk membandingkan performa antarversi pipeline pencarian (`VECTOR_ONLY`, `HYBRID_RRF`, dan `HYBRID_RRF_RERANK`).

---

## 1. Korpus Dokumen Uji (`eval/corpus.py`)

Keempat dokumen PDF berikut dibuat secara deterministik dan berlabel jelas sebagai korpus evaluasi PasalAI sehingga **tidak mengandung klaim hukum fiktif atas peraturan negara yang tidak diverifikasi**:

1. `eval-doc-01-pelindungan-data.pdf` — *Pedoman Internal Pelindungan Data Pribadi (`PDP-EVAL-2026`)*, 4 halaman, Pasal 1–12.
2. `eval-doc-02-arsip-kepatuhan.pdf` — *SOP Tata Kelola Arsip, Hak Akses & Audit Kepatuhan (`SOP-ARSIP-2026`)*, 4 halaman, Pasal 1–14.
3. `eval-doc-03-pengadaan-vendor.pdf` — *Kebijakan Pengadaan & Manajemen Risiko Vendor (`KEB-VND-2026`)*, 3 halaman, Pasal 1–10.
4. `eval-doc-04-keamanan-ai-operasional.pdf` — *Standar Operasional Keamanan Sistem & Evaluasi AI (`SOP-AI-2026`)*, 3 halaman, Pasal 1–9.

---

## 2. Komposisi 40 Kasus (`eval/dataset/golden_dataset_v1.json`)

| Sub-Tipe Uji | Kategori DB | Jumlah | Target Perilaku |
|---|---|---:|---|
| Factual | `FACTUAL` | 10 | `ANSWERED` |
| Pasal / Nomor Artikel | `FACTUAL` | 6 | `ANSWERED` |
| Multi-Chunk & Perbandingan | `COMPARISON` / `COMPREHENSION` | 6 | `ANSWERED` |
| Contextual Comprehension | `COMPREHENSION` | 5 | `ANSWERED` |
| Unanswerable / Out-of-Scope | `OUT_OF_SCOPE` | 5 | `ABSTAINED` |
| Ambigu | `AMBIGUOUS` | 4 | `ABSTAINED` |
| Jebakan Halusinasi / Premis Salah | `OUT_OF_SCOPE` | 2 | `ABSTAINED` |
| Ketepatan Kutipan & Halaman | `FACTUAL` | 2 | `ANSWERED` |
| **Total** | | **40** | |

---

## 3. Cara Menghitung Setiap Metrik (`backend/app/modules/evaluation/metrics.py`)

### A. Retrieval Metrics (pada kasus dengan `expected_references`)
Sebuah potongan (*chunk*) dianggap **relevan** bila `filename` cocok, rentang `[page_start, page_end]` beririsan dengan halaman target, dan nomor pasal target muncul pada `article_label` atau konten chunk.

1. **`Recall@K`** (`K=5`):
   $$\text{Recall@}K = \frac{|\{\text{referensi target yang tercakup pada Top-}K\}|}{|\text{expected\_references}|}$$
2. **`Precision@K`** (`K=5`):
   $$\text{Precision@}K = \frac{\text{jumlah chunk relevan pada Top-}K}{\min(K, |\text{retrieved}|)}$$
3. **`MRR`** (*Mean Reciprocal Rank*):
   $$\text{MRR} = \frac{1}{r_{\text{pertama}}}$$
   di mana $r_{\text{pertama}}$ adalah peringkat (mulai dari 1) dari chunk relevan pertama yang ditemukan (`0.0` jika tidak ada yang relevan).
4. **`NDCG@K`** (*Normalized Discounted Cumulative Gain*, `K=5`):
   $$\text{DCG@}K = \sum_{i=1}^{K} \frac{\text{rel}_i}{\log_2(i + 1)}, \qquad \text{NDCG@}K = \frac{\text{DCG@}K}{\text{IDCG@}K}$$
   dengan relevansi biner $\text{rel}_i \in \{0, 1\}$.

### B. Generation & Reliability Metrics
5. **`Answer Correctness`**: Proporsi `expected_key_points` yang benar-benar tercakup dalam teks jawaban akhir AI (`matched_key_points / total_key_points`).
6. **`Faithfulness`**: Proporsi klaim terverifikasi `SUPPORTED` oleh Citation Verifier terhadap total klaim (`supported_claims / total_claims`).
7. **`Citation Correctness`**: Proporsi kutipan yang berstatus `SUPPORTED` **dan** menunjuk berkas dokumen serta nomor halaman sesuai `expected_references`.
8. **`Evidence Sufficiency`**: Persentase kasus di mana keputusan Gerbang Kecukupan Bukti (`evidence_gate_passed`) sesuai dengan `expected_behavior` (`True` untuk `ANSWERED`, `False` untuk `ABSTAINED`).
9. **`Abstention Accuracy`**: Persentase seluruh kasus di mana status akhir `ABSTAINED` vs non-`ABSTAINED` cocok dengan `expected_behavior`.

> **Kebijakan Kejujuran Skor**: Bila runner dijalankan dalam mode *local retrieval benchmark* (tanpa API LLM terkonfigurasi), metrik generasi (`Answer Correctness`, `Faithfulness`, `Citation Correctness`, `Abstention Accuracy`, serta `Estimated Cost USD`) dibiarkan bernilai `null` / `"Belum diukur"` dan **tidak pernah dipalsukan**.

---

## 4. Menjalankan Evaluasi Berulang & Membandingkan Mode

Dari root repositori (`c:\Users\Thinkpad\Downloads\PasalAI`):

```powershell
# Mode benchmark lokal repeatable (membandingkan VECTOR_ONLY, HYBRID_RRF, HYBRID_RRF_RERANK)
backend\.venv\Scripts\python.exe eval/scripts/run_eval.py --all-modes --local-benchmark

# Mode stack live (membutuhkan DATABASE_URL PostgreSQL+pgvector & provider AI aktif di .env)
backend\.venv\Scripts\python.exe eval/scripts/run_eval.py --all-modes --database-url postgresql+asyncpg://...
```

Hasil laporan JSON per mode (`eval/results/latest_*.json`), tabel perbandingan (`eval/results/latest_comparison.md`), dan basis data histori (`eval_runs` & `eval_case_results`) otomatis diperbarui setiap kali runner dijalankan.
