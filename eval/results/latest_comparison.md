# Laporan Evaluasi RAG PasalAI (40 Kasus)

- **Dataset**: `golden-v1.0` (40 kasus)
- **Mode Eksekusi**: `local_retrieval_benchmark`
- **Evaluasi Generasi LLM**: `Tidak (LLM API belum dikonfigurasi)`

## Perbandingan Antar Mode Retrieval

| Metrik | VECTOR_ONLY | HYBRID_RRF | HYBRID_RRF_RERANK |
|---|---|---|---|
| Recall@5 | 0.9828 | 1.0000 | 0.9483 |
| Precision@5 | 0.2552 | 0.2621 | 0.4057 |
| MRR | 0.9207 | 0.9483 | 0.8621 |
| NDCG@5 | 0.9220 | 0.9523 | 0.8864 |
| Evidence Sufficiency Rate | 0.9250 | 0.7250 | 0.8250 |
| Answer Correctness | Belum diukur | Belum diukur | Belum diukur |
| Faithfulness | Belum diukur | Belum diukur | Belum diukur |
| Citation Correctness | Belum diukur | Belum diukur | Belum diukur |
| Abstention Accuracy | Belum diukur | Belum diukur | Belum diukur |
| P50 Latency (ms) | 30.0000 | 27.0000 | 27.0000 |
| P95 Latency (ms) | 43.0500 | 30.0000 | 29.0500 |
| Estimated Cost (USD) | Belum diukur | Belum diukur | Belum diukur |
