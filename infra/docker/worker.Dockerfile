FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    UV_SYSTEM_PYTHON=1 \
    UV_CACHE_DIR=/tmp/uv-cache

WORKDIR /app

RUN pip install --no-cache-dir uv==0.5.31 && \
    groupadd --system appgroup && \
    useradd --system --gid appgroup --create-home appuser

COPY backend/pyproject.toml backend/uv.lock* /app/
RUN uv sync --frozen --no-dev || uv sync --no-dev

COPY --chown=appuser:appgroup backend /app
RUN chown -R appuser:appgroup /app

USER appuser

CMD ["uv", "run", "--no-sync", "arq", "app.workers.arq_app.WorkerSettings"]
