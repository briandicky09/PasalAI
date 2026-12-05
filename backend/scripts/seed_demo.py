import asyncio
import json
import sys
from dataclasses import asdict
from pathlib import Path

# Pastikan root /backend tersedia di sys.path saat dijalankan sebagai skrip langsung
BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

import app.db.models  # noqa: E402, F401
from app.ai.embeddings import resolve_embedding_provider  # noqa: E402
from app.core.config import get_settings  # noqa: E402
from app.core.database import async_session_factory, engine  # noqa: E402
from app.core.storage import StorageService  # noqa: E402
from app.modules.demo.seed import seed_public_demo  # noqa: E402


async def _run() -> int:
    settings = get_settings()
    if settings.embedding_provider.lower() == "unconfigured":
        print(
            json.dumps(
                {
                    "ok": False,
                    "error": (
                        "EMBEDDING_PROVIDER masih bernilai 'unconfigured'. "
                        "Konfigurasikan EMBEDDING_PROVIDER dan EMBEDDING_API_KEY di .env "
                        "sebelum menjalankan seed demo."
                    ),
                },
                ensure_ascii=False,
                indent=2,
            ),
            file=sys.stderr,
        )
        return 1

    storage = StorageService(settings)
    storage_health = await storage.check_health()
    if not storage_health.bucket_accessible:
        print(
            json.dumps(
                {
                    "ok": False,
                    "error": f"Object storage belum siap: {storage_health.detail}",
                },
                ensure_ascii=False,
                indent=2,
            ),
            file=sys.stderr,
        )
        return 1

    embedding_provider = resolve_embedding_provider(settings)
    try:
        async with async_session_factory() as db:
            result = await seed_public_demo(
                db=db,
                storage=storage,
                embedding_provider=embedding_provider,
                settings=settings,
            )
            print(json.dumps({"ok": True, **asdict(result)}, ensure_ascii=False, indent=2))
            return 0
    finally:
        await engine.dispose()


def main() -> None:
    raise SystemExit(asyncio.run(_run()))


if __name__ == "__main__":
    main()
