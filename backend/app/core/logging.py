import logging
import re
import sys
from typing import Any

import structlog
from structlog.types import EventDict, Processor

SENSITIVE_KEY_MARKERS = (
    "password",
    "secret",
    "token",
    "api_key",
    "apikey",
    "authorization",
    "cookie",
    "credential",
)

_URL_CREDS_RE = re.compile(r"([a-zA-Z][a-zA-Z0-9+.-]*://)([^:/@\s]*):([^@\s]+)@")
_BEARER_RE = re.compile(r"(Bearer\s+)[A-Za-z0-9._~+/-]+=*", re.IGNORECASE)
_INLINE_SECRET_RE = re.compile(
    r"((?:password|secret|token|api[_-]?key|credential)\s*[=:]\s*)([^\s,;'\"]+)",
    re.IGNORECASE,
)


def sanitize_error_string(text: str, *, max_len: int = 240) -> str:
    """Menyamarkan kredensial URL, token Bearer, dan karakter kontrol pada pesan error/log."""
    cleaned = re.sub(r"[\x00-\x1f\x7f]+", " ", str(text))
    cleaned = _URL_CREDS_RE.sub(r"\1[REDACTED]:[REDACTED]@", cleaned)
    cleaned = _BEARER_RE.sub(r"\1[REDACTED]", cleaned)
    cleaned = _INLINE_SECRET_RE.sub(r"\1[REDACTED]", cleaned)
    cleaned = cleaned.strip()
    if len(cleaned) > max_len:
        return f"{cleaned[: max_len - 3]}..."
    return cleaned


def _redact_value(value: Any) -> Any:
    if isinstance(value, str):
        return sanitize_error_string(value, max_len=2000)
    if isinstance(value, dict):
        return {
            key: (
                "[REDACTED]"
                if any(marker in str(key).lower() for marker in SENSITIVE_KEY_MARKERS)
                else _redact_value(val)
            )
            for key, val in value.items()
        }
    if isinstance(value, list):
        return [_redact_value(item) for item in value]
    return value


def redact_sensitive_fields(_: Any, __: str, event_dict: EventDict) -> EventDict:
    """Menyaring field sensitif agar tidak pernah tercetak ke log terstruktur."""
    for key in list(event_dict.keys()):
        if any(marker in key.lower() for marker in SENSITIVE_KEY_MARKERS):
            event_dict[key] = "[REDACTED]"
        else:
            event_dict[key] = _redact_value(event_dict[key])
    return event_dict


def configure_logging(log_level: str = "INFO") -> None:
    """Mengonfigurasi structlog JSON logging untuk backend dan ARQ worker."""
    shared_processors: list[Processor] = [
        structlog.contextvars.merge_contextvars,
        structlog.stdlib.add_log_level,
        structlog.stdlib.add_logger_name,
        structlog.processors.TimeStamper(fmt="iso", utc=True),
        redact_sensitive_fields,
    ]

    structlog.configure(
        processors=[
            *shared_processors,
            structlog.processors.StackInfoRenderer(),
            structlog.processors.format_exc_info,
            structlog.processors.JSONRenderer(),
        ],
        wrapper_class=structlog.make_filtering_bound_logger(
            getattr(logging, log_level.upper(), logging.INFO)
        ),
        context_class=dict,
        logger_factory=structlog.stdlib.LoggerFactory(),
        cache_logger_on_first_use=True,
    )

    logging.basicConfig(
        format="%(message)s",
        stream=sys.stdout,
        level=getattr(logging, log_level.upper(), logging.INFO),
        force=True,
    )


def get_logger(name: str) -> structlog.stdlib.BoundLogger:
    return structlog.stdlib.get_logger(name)
