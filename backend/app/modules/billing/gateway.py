import base64
import hashlib
from dataclasses import dataclass
from typing import Any

import httpx

from app.core.config import Settings
from app.core.exceptions import ServiceUnavailableError
from app.core.logging import get_logger, sanitize_error_string
from app.core.security import constant_time_compare

logger = get_logger(__name__)

MIDTRANS_SNAP_SANDBOX_URL = "https://app.sandbox.midtrans.com/snap/v1/transactions"
MIDTRANS_SNAP_PROD_URL = "https://app.midtrans.com/snap/v1/transactions"
XENDIT_INVOICE_URL = "https://api.xendit.co/v2/invoices"


@dataclass(frozen=True)
class GatewayCheckoutResult:
    provider: str
    external_reference: str
    checkout_url: str
    sandbox_mode: bool
    raw_response: dict[str, Any]


def verify_midtrans_signature(
    *,
    order_id: str,
    status_code: str,
    gross_amount: str,
    server_key: str | None,
    signature_key: str | None,
) -> bool:
    """Verifikasi SHA-512 signature webhook Midtrans sesuai dokumentasi resmi Midtrans."""
    if not server_key or not server_key.strip() or not signature_key:
        return False
    payload_str = f"{order_id}{status_code}{gross_amount}{server_key.strip()}"
    expected = hashlib.sha512(payload_str.encode("utf-8")).hexdigest().lower()
    return constant_time_compare(expected, signature_key.strip().lower())


def verify_xendit_callback_token(
    *,
    provided_token: str | None,
    expected_token: str | None,
) -> bool:
    """Verifikasi header x-callback-token pada webhook Xendit Invoice v2."""
    if not expected_token or not expected_token.strip() or not provided_token:
        return False
    return constant_time_compare(provided_token.strip(), expected_token.strip())


def has_live_gateway_credentials(settings: Settings, provider: str | None = None) -> bool:
    target = (provider or settings.payment_provider).strip().lower()
    if target == "midtrans":
        return bool((settings.midtrans_server_key or "").strip())
    if target == "xendit":
        return bool((settings.xendit_secret_key or "").strip())
    return False


async def create_gateway_checkout(
    *,
    settings: Settings,
    provider: str,
    external_reference: str,
    invoice_number: str,
    amount_idr: int,
    plan_name: str,
    workspace_name: str,
    customer_email: str,
    customer_name: str,
) -> GatewayCheckoutResult:
    """Buat sesi pembayaran via Midtrans Snap / Xendit Invoice atau mode sandbox dev/test."""
    normalized_provider = provider.strip().lower()
    base_frontend = settings.frontend_base_url.rstrip("/")
    redirect_finish_url = f"{base_frontend}/app/billing?ref={external_reference}"

    if normalized_provider == "midtrans":
        server_key = (settings.midtrans_server_key or "").strip()
        if settings.payment_provider != "midtrans" or not server_key:
            if settings.app_env in {"staging", "production"}:
                raise ServiceUnavailableError(
                    code="PAYMENT_GATEWAY_NOT_CONFIGURED",
                    message=(
                        "Gateway pembayaran Midtrans belum dikonfigurasi oleh operator platform."
                    ),
                )
            return GatewayCheckoutResult(
                provider="midtrans",
                external_reference=external_reference,
                checkout_url=f"{redirect_finish_url}&sandbox_checkout=midtrans",
                sandbox_mode=True,
                raw_response={"mode": "local_sandbox", "provider": "midtrans"},
            )

        endpoint = (
            MIDTRANS_SNAP_PROD_URL if settings.midtrans_is_production else MIDTRANS_SNAP_SANDBOX_URL
        )
        auth_token = base64.b64encode(f"{server_key}:".encode()).decode("ascii")
        midtrans_body: dict[str, Any] = {
            "transaction_details": {
                "order_id": external_reference,
                "gross_amount": amount_idr,
            },
            "item_details": [
                {
                    "id": invoice_number,
                    "price": amount_idr,
                    "quantity": 1,
                    "name": f"PasalAI {plan_name} ({workspace_name})"[:50],
                }
            ],
            "customer_details": {
                "first_name": customer_name[:50] or "Pelanggan PasalAI",
                "email": customer_email,
            },
            "callbacks": {"finish": redirect_finish_url},
        }
        try:
            async with httpx.AsyncClient(timeout=20.0) as client:
                resp = await client.post(
                    endpoint,
                    headers={
                        "Authorization": f"Basic {auth_token}",
                        "Accept": "application/json",
                        "Content-Type": "application/json",
                    },
                    json=midtrans_body,
                )
            if resp.status_code not in {200, 201}:
                logger.warning(
                    "midtrans_checkout_failed",
                    status_code=resp.status_code,
                    detail=sanitize_error_string(resp.text, max_len=300),
                )
                raise ServiceUnavailableError(
                    code="PAYMENT_GATEWAY_ERROR",
                    message="Midtrans gagal membuat tautan pembayaran. Silakan coba lagi.",
                )
            data = resp.json()
            redirect_url = str(data.get("redirect_url") or "").strip()
            if not redirect_url:
                raise ServiceUnavailableError(
                    code="PAYMENT_GATEWAY_ERROR",
                    message="Midtrans tidak mengembalikan redirect_url transaksi.",
                )
            return GatewayCheckoutResult(
                provider="midtrans",
                external_reference=external_reference,
                checkout_url=redirect_url,
                sandbox_mode=not settings.midtrans_is_production,
                raw_response=data if isinstance(data, dict) else {},
            )
        except ServiceUnavailableError:
            raise
        except Exception as exc:
            logger.warning(
                "midtrans_checkout_exception",
                detail=sanitize_error_string(f"{type(exc).__name__}: {exc}", max_len=300),
            )
            raise ServiceUnavailableError(
                code="PAYMENT_GATEWAY_UNAVAILABLE",
                message="Koneksi ke gateway Midtrans sedang mengalami gangguan.",
            ) from exc

    if normalized_provider == "xendit":
        secret_key = (settings.xendit_secret_key or "").strip()
        if settings.payment_provider != "xendit" or not secret_key:
            if settings.app_env in {"staging", "production"}:
                raise ServiceUnavailableError(
                    code="PAYMENT_GATEWAY_NOT_CONFIGURED",
                    message=(
                        "Gateway pembayaran Xendit belum dikonfigurasi oleh operator platform."
                    ),
                )
            return GatewayCheckoutResult(
                provider="xendit",
                external_reference=external_reference,
                checkout_url=f"{redirect_finish_url}&sandbox_checkout=xendit",
                sandbox_mode=True,
                raw_response={"mode": "local_sandbox", "provider": "xendit"},
            )

        xendit_body: dict[str, Any] = {
            "external_id": external_reference,
            "amount": amount_idr,
            "currency": "IDR",
            "payer_email": customer_email,
            "description": f"Langganan PasalAI {plan_name} — {workspace_name} ({invoice_number})",
            "success_redirect_url": f"{redirect_finish_url}&status=success",
            "failure_redirect_url": f"{redirect_finish_url}&status=failed",
        }
        try:
            async with httpx.AsyncClient(timeout=20.0) as client:
                resp = await client.post(
                    XENDIT_INVOICE_URL,
                    auth=(secret_key, ""),
                    headers={"Content-Type": "application/json"},
                    json=xendit_body,
                )
            if resp.status_code not in {200, 201}:
                logger.warning(
                    "xendit_checkout_failed",
                    status_code=resp.status_code,
                    detail=sanitize_error_string(resp.text, max_len=300),
                )
                raise ServiceUnavailableError(
                    code="PAYMENT_GATEWAY_ERROR",
                    message="Xendit gagal membuat invoice pembayaran. Silakan coba lagi.",
                )
            data = resp.json()
            invoice_url = str(data.get("invoice_url") or "").strip()
            if not invoice_url:
                raise ServiceUnavailableError(
                    code="PAYMENT_GATEWAY_ERROR",
                    message="Xendit tidak mengembalikan invoice_url.",
                )
            return GatewayCheckoutResult(
                provider="xendit",
                external_reference=external_reference,
                checkout_url=invoice_url,
                sandbox_mode=secret_key.startswith("xnd_development_"),
                raw_response=data if isinstance(data, dict) else {},
            )
        except ServiceUnavailableError:
            raise
        except Exception as exc:
            logger.warning(
                "xendit_checkout_exception",
                detail=sanitize_error_string(f"{type(exc).__name__}: {exc}", max_len=300),
            )
            raise ServiceUnavailableError(
                code="PAYMENT_GATEWAY_UNAVAILABLE",
                message="Koneksi ke gateway Xendit sedang mengalami gangguan.",
            ) from exc

    raise ServiceUnavailableError(
        code="UNSUPPORTED_PAYMENT_PROVIDER",
        message=f"Provider pembayaran '{provider}' tidak didukung.",
    )
