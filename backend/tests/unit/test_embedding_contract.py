import httpx
import pytest
from app.ai.embeddings import OpenAICompatibleEmbeddingProvider
from app.core.config import Settings
from app.core.exceptions import ServiceUnavailableError


@pytest.mark.parametrize(
    "case", ["ordered", "duplicate", "missing", "invalid", "unauthorized", "retry"]
)
async def test_embedding_contract(test_settings: Settings, case: str) -> None:
    settings = test_settings.model_copy(
        update={"embedding_api_key": "fixture", "ai_max_retries": 1}
    )
    provider = OpenAICompatibleEmbeddingProvider(settings)
    calls = 0

    def handler(request: httpx.Request) -> httpx.Response:
        nonlocal calls
        calls += 1
        if case == "unauthorized":
            return httpx.Response(401)
        if case == "retry" and calls == 1:
            return httpx.Response(503)
        if case == "invalid":
            return httpx.Response(200, content=b"invalid")
        data = [{"index": i, "embedding": [i + 1] * provider.dimension} for i in (1, 0)]
        if case == "duplicate":
            data[0]["index"] = 0
        if case == "missing":
            data.pop()
        return httpx.Response(200, json={"data": data})

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        if case in {"ordered", "retry"}:
            vectors, _ = await provider._post_batch(client, ["a", "b"])
            assert [v[0] for v in vectors] == [1, 2]
        else:
            with pytest.raises(ServiceUnavailableError):
                await provider._post_batch(client, ["a", "b"])
    assert calls == (2 if case == "retry" else 1)
