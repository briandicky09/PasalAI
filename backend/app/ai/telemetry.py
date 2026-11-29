from typing import Any

from app.core.config import Settings


def _to_int_or_none(value: Any) -> int | None:
    if isinstance(value, bool):
        return None
    if isinstance(value, int):
        return value if value >= 0 else None
    if isinstance(value, float) and value >= 0:
        return int(value)
    return None


def compute_verifiable_cost_usd(
    input_tokens: int | None,
    output_tokens: int | None,
    settings: Settings,
) -> float | None:
    """Hitung estimasi biaya USD secara jujur hanya jika token dan tarif per 1M token tersedia."""
    if input_tokens is None or output_tokens is None:
        return None
    in_rate = settings.llm_input_cost_per_1m_usd
    out_rate = settings.llm_output_cost_per_1m_usd
    if input_tokens > 0 and in_rate is None:
        return None
    if output_tokens > 0 and out_rate is None:
        return None
    if in_rate is None and out_rate is None:
        return None
    total_usd = ((input_tokens / 1_000_000.0) * (in_rate or 0.0)) + (
        (output_tokens / 1_000_000.0) * (out_rate or 0.0)
    )
    return round(total_usd, 6)


def normalize_token_usage(
    raw_usage: dict[str, Any] | None,
    *,
    provider: str,
    model: str,
    settings: Settings,
) -> dict[str, Any]:
    """Menstandarkan payload penggunaan token dan menghitung biaya hanya bila dapat diverifikasi."""
    raw = raw_usage or {}
    input_tokens = _to_int_or_none(raw.get("input_tokens"))
    if input_tokens is None:
        input_tokens = _to_int_or_none(raw.get("prompt_tokens"))

    output_tokens = _to_int_or_none(raw.get("output_tokens"))
    if output_tokens is None:
        output_tokens = _to_int_or_none(raw.get("completion_tokens"))

    total_tokens = _to_int_or_none(raw.get("total_tokens"))
    if total_tokens is None and input_tokens is not None and output_tokens is not None:
        total_tokens = input_tokens + output_tokens

    estimated_cost_usd = compute_verifiable_cost_usd(input_tokens, output_tokens, settings)

    return {
        "provider": provider,
        "model": model,
        "input_tokens": input_tokens,
        "output_tokens": output_tokens,
        "total_tokens": total_tokens,
        "estimated_cost_usd": estimated_cost_usd,
    }
