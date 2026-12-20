# Contributing to PasalAI

Thank you for contributing to **PasalAI**! Every bug fix, retrieval improvement, test, and documentation update helps make grounded regulation intelligence more reliable.

## Prerequisites

- **Docker Engine & Compose v2** (recommended full local stack: PostgreSQL 16 + `pgvector`, Redis 7, MinIO, Mailpit)
- **Python 3.12+** and [`uv`](https://docs.astral.sh/uv/) (for `backend/`)
- **Node.js 22+** and `npm` (for `frontend/`)

## Local Setup

```bash
git clone https://github.com/<your-username>/PasalAI.git
cd PasalAI
cp .env.example .env
docker compose up -d --build
```

For separate backend/frontend development:

```bash
# Backend
cd backend && uv sync --frozen && uv run uvicorn app.main:app --reload

# Frontend
cd frontend && npm ci && npm run dev
```

## Quality Checks (Matching `.github/workflows/ci.yml`)

Run the checks for every area you modify before opening a pull request:

```bash
# Backend lint, formatting, strict typing & tests
cd backend
uv run ruff check .
uv run ruff format --check .
uv run mypy app
uv run pytest -v

# Frontend lint, typecheck & unit tests
cd frontend
npm run lint
npx tsc --noEmit
npm test

# Optional Chromium E2E tests
npm run test:e2e
```

## Pull Request Guidelines

1. Fork this repository and create a focused branch from `main` (e.g., `fix/chunker-ayat-boundary`, `docs/update-env-guide`).
2. Keep pull requests focused on one logical change.
3. Add unit, integration, or security tests covering new behavior or bug fixes.
4. Never commit `.env` files, API keys, credentials, or private documents.
5. Describe what changed, why, and the exact checks you ran in your PR description.

## License

By contributing to PasalAI, you agree that your contributions are licensed under the [Apache License 2.0](LICENSE).
