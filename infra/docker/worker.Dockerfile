FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    UV_SYSTEM_PYTHON=1

WORKDIR /app

RUN pip install --no-cache-dir uv==0.5.31

COPY backend/pyproject.toml backend/uv.lock* /app/
RUN uv sync --frozen --no-dev || uv sync --no-dev

COPY backend /app

CMD ["uv", "run", "arq", "app.workers.arq_app.WorkerSettings"]
