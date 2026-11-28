.PHONY: up down logs migrate backend-lint backend-test frontend-lint frontend-test

up:
	docker compose up -d --build

down:
	docker compose down

logs:
	docker compose logs -f --tail=100

migrate:
	cd backend && uv run alembic upgrade head

backend-lint:
	cd backend && uv run ruff check . && uv run ruff format --check . && uv run mypy app

backend-test:
	cd backend && uv run pytest -v

frontend-lint:
	cd frontend && npm run lint && npx tsc --noEmit

frontend-test:
	cd frontend && npm test
