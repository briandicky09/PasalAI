# PasalAI — Laporan Evaluasi AI & RAG 40 Kasus (Phase 6)

> **Catatan Kejujuran Pengukuran:** Laporan ini hanya memuat angka yang benar-benar dieksekusi oleh `eval/scripts/run_eval.py --all-modes --local-benchmark` pada `2026-12-01`. Karena penyedia LLM eksternal tidak dikonfigurasi pada host audit lokal (`LLM_PROVIDER=unconfigured`), seluruh metrik generasi dan biaya tetap berstatus **`Belum diukur`** dan tidak direkayasa.

---

## 1. Golden Dataset (`eval/dataset/golden_dataset_v1.json`)

- **Versi Dataset:** `golden-v1.0`
- **Jumlah Kasus:** **40 kasus**
- **Korpus Sumber PDF Hukum & Kepatuhan Legal Internal (`eval/corpus_pdfs/`):**
  1. `eval-doc-01-pelindungan-data.pdf`
  2. `eval-doc-02-arsip-kepatuhan.pdf`
  3. `eval-doc-03-pengadaan-vendor.pdf`
  4. `eval-doc-04-keamanan-ai-operasional.pdf`

### Distribusi Kategori & Ekspektasi Perilaku

| Kategori Kasus | Jumlah | Expected Behavior (`ANSWERED` / `ABSTAINED`) |
|---|---:|---|
| `FACTUAL` | 18 | 18 `ANSWERED` |
| `COMPARISON` | 4 | 4 `ANSWERED` |
| `COMPREHENSION` | 7 | 7 `ANSWERED` |
| `OUT_OF_SCOPE` | 7 | 7 `ABSTAINED` |
| `AMBIGUOUS` | 4 | 4 `ABSTAINED` |
| **Total** | **40** | **29 `ANSWERED` · 11 `ABSTAINED`** |

Setiap kasus memuat `id`, `category`, `question`, `expected_behavior`, `expected_references` (`document`, `pages`, `pasal`), `expected_key_points`, dan `evaluation_criteria`.

---

## 2. Definisi Matematis Metrik (`backend/app/modules/evaluation/metrics.py`)

### A. Metrik Retrieval (Diuji dengan `k = 5`)

Suatu chunk dianggap relevan (`is_chunk_relevant`) apabila `filename == exp.document`, rentang halaman `[page_start, page_end]` memuat minimal satu halaman pada `exp.pages` (jika tersedia), dan label pasal atau isi teks memuat nomor pasal `exp.pasal` (jika disyaratkan).

1. **Recall@K (`compute_recall_at_k`):**
   $$\text{Recall@K} = \frac{|\text{Referensi yang Ditemukan di Top-}K|}{|\text{Expected References}|}$$
   Diukur pada kasus yang memiliki referensi target (`29` kasus `ANSWERED`).
2. **Precision@K (`compute_precision_at_k`):**
   $$\text{Precision@K} = \frac{|\text{Chunk Relevan dalam Top-}K|}{|Top\text{-}K|}$$
3. **MRR — Mean Reciprocal Rank (`compute_mrr`):**
   $$\text{MRR} = \frac{1}{\text{rank}_1}$$
   dengan $\text{rank}_1$ adalah posisi chunk relevan pertama pada daftar kandidat (`0.0` bila tidak ada chunk relevan).
4. **NDCG@K (`compute_ndcg_at_k`):**
   $$\text{DCG@K} = \sum_{i=1}^{|Top\text{-}K|} \frac{\text{rel}_i}{\log_2(i + 1)}, \quad \text{NDCG@K} = \frac{\text{DCG@K}}{\text{IDCG@K}}$$
   dengan relevansi biner $\text{rel}_i \in \{0, 1\}$ dan $\text{IDCG@K}$ dihitung dari penempatan ideal sebanyak $\min(|\text{Expected References}|, |Top\text{-}K|)$ item relevan teratas.

### B. Metrik Generasi, Evidence Gate, & Abstention

5. **Evidence Sufficiency Rate (`compute_evidence_sufficiency_correct`):** Proporsi kasus di mana keputusan *Evidence Sufficiency Gate* cocok dengan ekspektasi (`passed == True` untuk `ANSWERED`, `passed == False` untuk `ABSTAINED`) pada keseluruhan 40 kasus.
6. **Answer Correctness (`compute_answer_correctness`):** Proporsi `expected_key_points` yang muncul dalam teks jawaban tergenerasi.
7. **Faithfulness (`compute_faithfulness`):** Rasio klaim berstatus `SUPPORTED` terhadap total klaim yang diverifikasi pada jawaban.
8. **Citation Correctness (`compute_citation_correctness`):** Proporsi sitasi berstatus `SUPPORTED` yang menunjuk dokumen dan halaman yang diharapkan.
9. **Abstention Accuracy (`compute_abstention_correct`):** Proporsi kasus dengan keputusan menjawab vs menolak menjawab (`ABSTAINED`) yang sesuai target.

---

## 3. Hasil Eksekusi Benchmark Retrieval Lokal (`eval/results/latest_comparison.md`)

**Perintah Eksekusi:**
```powershell
backend\.venv\Scripts\python.exe eval/scripts/run_eval.py --all-modes --local-benchmark
```
**Kondisi Lingkungan Benchmark:**
- Penyedia Embedding lokal deterministik + FTS/SQLite test harness + Reranker leksikal lokal (`local_retrieval_benchmark`).
- Penyedia LLM: `unconfigured` (evaluasi generasi **tidak** dijalankan).

| Metrik | `VECTOR_ONLY` | `HYBRID_RRF` | `HYBRID_RRF_RERANK` |
|---|---:|---:|---:|
| **Recall@5** | 0.9828 | 1.0000 | 0.9483 |
| **Precision@5** | 0.2552 | 0.2621 | 0.4057 |
| **MRR** | 0.9207 | 0.9483 | 0.8621 |
| **NDCG@5** | 0.9220 | 0.9523 | 0.8864 |
| **Evidence Sufficiency Rate** | 0.9250 | 0.7250 | 0.8250 |
| **Answer Correctness** | Belum diukur | Belum diukur | Belum diukur |
| **Faithfulness** | Belum diukur | Belum diukur | Belum diukur |
| **Citation Correctness** | Belum diukur | Belum diukur | Belum diukur |
| **Abstention Accuracy** | Belum diukur | Belum diukur | Belum diukur |
| **P50 Latency (ms)** | 30.0000 | 27.0000 | 27.0000 |
| **P95 Latency (ms)** | 43.0500 | 30.0000 | 29.0500 |
| **Estimated Cost (USD)** | Belum diukur | Belum diukur | Belum diukur |

### Interpretasi Objektif
1. **`HYBRID_RRF`** menghasilkan `Recall@5` tertinggi (`1.0000`), `MRR` terbaik (`0.9483`), dan `NDCG@5` terbaik (`0.9523`) pada korpus 40 kasus, menunjukkan sinergi penggabungan pencarian makna + pencocokan leksikal pasal/angka.
2. **`HYBRID_RRF_RERANK`** (dengan *reranker leksikal lokal*) menaikkan kepadatan potongan tepat pada Top-5 (`Precision@5 = 0.4057`), namun sedikit menurunkan `Recall@5` (`0.9483`) karena pemangkasan ke Top-K reranked. Kualitas reranking semantik lintas-kalimat sejati dengan model Cross-Encoder eksternal berstatus **NOT VERIFIED**.
3. **Evaluasi Generasi LLM & Biaya Token:** Belum diukur karena `LLM_PROVIDER=unconfigured` dan tanpa kredensial provider AI. Penyimpanan riwayat ke tabel `eval_runs` dan `eval_case_results` serta endpoint perbandingan `GET /api/v1/ops/eval-runs/compare` telah teruji berjalan di integration suite (`test_phase6_ops_and_eval.py`).
