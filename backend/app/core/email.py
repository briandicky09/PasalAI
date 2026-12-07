import asyncio
import html
import smtplib
from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from email.message import EmailMessage

import httpx

from app.core.config import Settings, get_settings
from app.core.logging import get_logger, sanitize_error_string

logger = get_logger(__name__)


@dataclass(slots=True)
class EmailDispatchResult:
    delivered: bool
    driver: str
    detail: str
    dev_action_url: str | None = None


@dataclass(slots=True)
class OutboundEmailRecord:
    to_email: str
    subject: str
    body_text: str
    action_url: str | None = None
    html_body: str | None = None


def render_transactional_email(
    *,
    title: str,
    intro: str,
    cta_label: str,
    cta_url: str,
    footer_note: str,
) -> tuple[str, str]:
    """Menghasilkan pasangan (text_body, html_body) yang aman untuk email transaksional PasalAI."""
    text_body = f"{title}\n\n{intro}\n\n{cta_label}: {cta_url}\n\n{footer_note}"

    esc_title = html.escape(title, quote=True)
    esc_intro = html.escape(intro, quote=True)
    esc_cta_label = html.escape(cta_label, quote=True)
    esc_cta_url = html.escape(cta_url, quote=True)
    esc_footer = html.escape(footer_note, quote=True)

    html_body = (
        "<!doctype html>"
        '<html lang="id"><body style="margin:0;padding:24px;background:#F8FAFC;'
        'font-family:Inter,Arial,sans-serif;color:#0F172A;">'
        '<table role="presentation" width="100%" cellspacing="0" cellpadding="0"'
        ' style="max-width:560px;margin:0 auto;background:#FFFFFF;border:1px solid #E2E8F0;'
        'border-radius:12px;padding:28px;">'
        "<tr><td>"
        '<p style="margin:0 0 12px;font-size:12px;font-weight:700;letter-spacing:0.06em;'
        'text-transform:uppercase;color:#1E3A5F;">PasalAI</p>'
        f'<h1 style="margin:0 0 12px;font-size:20px;line-height:1.35;color:#0F172A;">'
        f"{esc_title}</h1>"
        f'<p style="margin:0 0 22px;font-size:14px;line-height:1.6;color:#334155;">'
        f"{esc_intro}</p>"
        f'<p style="margin:0 0 22px;">'
        f'<a href="{esc_cta_url}" style="display:inline-block;padding:11px 20px;'
        "background:#0F172A;color:#FFFFFF;text-decoration:none;border-radius:8px;"
        'font-size:14px;font-weight:600;">'
        f"{esc_cta_label}</a></p>"
        '<p style="margin:0 0 10px;font-size:12px;line-height:1.5;color:#64748B;'
        'word-break:break-all;">'
        f"Jika tombol tidak berfungsi, salin tautan ini: {esc_cta_url}</p>"
        f'<p style="margin:0;font-size:12px;line-height:1.5;color:#64748B;'
        f'border-top:1px solid #E2E8F0;padding-top:14px;">{esc_footer}</p>'
        "</td></tr></table></body></html>"
    )
    return text_body, html_body


class BaseEmailProvider(ABC):
    """Abstraksi layanan email untuk pemulihan kata sandi, verifikasi email, dan undangan."""

    @abstractmethod
    async def send_email(
        self,
        *,
        to_email: str,
        subject: str,
        body_text: str,
        action_url: str | None = None,
        html_body: str | None = None,
    ) -> EmailDispatchResult: ...


class DevEmailProvider(BaseEmailProvider):
    """Adapter lokal development: mencatat email tanpa mengklaim pengiriman eksternal nyata."""

    def __init__(self) -> None:
        self.outbox: list[OutboundEmailRecord] = []

    async def send_email(
        self,
        *,
        to_email: str,
        subject: str,
        body_text: str,
        action_url: str | None = None,
        html_body: str | None = None,
    ) -> EmailDispatchResult:
        self.outbox.append(
            OutboundEmailRecord(
                to_email=to_email,
                subject=subject,
                body_text=body_text,
                action_url=action_url,
                html_body=html_body,
            )
        )
        logger.info(
            "dev_email_recorded_not_sent_externally",
            to_email=to_email,
            subject=subject,
            has_action_url=action_url is not None,
        )
        return EmailDispatchResult(
            delivered=False,
            driver="dev",
            detail=(
                "Email tidak dikirim via SMTP (mode development). Tautan dicatat untuk pengujian."
            ),
            dev_action_url=action_url,
        )


@dataclass(slots=True)
class SmtpEmailProvider(BaseEmailProvider):
    settings: Settings
    _records: list[OutboundEmailRecord] = field(default_factory=list)

    def _send_sync(
        self,
        to_email: str,
        subject: str,
        body_text: str,
        html_body: str | None = None,
    ) -> None:
        msg = EmailMessage()
        msg["From"] = self.settings.resolved_email_from
        msg["To"] = to_email
        msg["Subject"] = subject
        msg.set_content(body_text)
        if html_body:
            msg.add_alternative(html_body, subtype="html")

        with smtplib.SMTP(self.settings.smtp_host, self.settings.smtp_port, timeout=10) as server:
            if self.settings.smtp_use_tls:
                server.starttls()
            if self.settings.smtp_username and self.settings.smtp_password:
                server.login(self.settings.smtp_username, self.settings.smtp_password)
            server.send_message(msg)

    async def send_email(
        self,
        *,
        to_email: str,
        subject: str,
        body_text: str,
        action_url: str | None = None,
        html_body: str | None = None,
    ) -> EmailDispatchResult:
        await asyncio.to_thread(self._send_sync, to_email, subject, body_text, html_body)
        return EmailDispatchResult(
            delivered=True,
            driver="smtp",
            detail="Email berhasil dikirim melalui SMTP.",
            dev_action_url=None,
        )


@dataclass(slots=True)
class ResendEmailProvider(BaseEmailProvider):
    """Adapter Resend HTTP API untuk pengiriman email transaksional produksi."""

    settings: Settings
    max_retries: int = 2
    timeout_seconds: float = 15.0

    async def send_email(
        self,
        *,
        to_email: str,
        subject: str,
        body_text: str,
        action_url: str | None = None,
        html_body: str | None = None,
    ) -> EmailDispatchResult:
        api_key = (self.settings.resend_api_key or "").strip()
        if not api_key:
            raise RuntimeError("RESEND_API_KEY belum dikonfigurasi.")

        endpoint = f"{self.settings.resend_base_url.rstrip('/')}/emails"
        payload: dict[str, object] = {
            "from": self.settings.resolved_email_from,
            "to": [to_email],
            "subject": subject,
            "text": body_text,
        }
        if html_body:
            payload["html"] = html_body

        headers = {
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
        }

        recipient_domain = to_email.split("@")[-1] if "@" in to_email else "unknown"
        last_error = "unknown"

        async with httpx.AsyncClient(timeout=self.timeout_seconds) as client:
            for attempt in range(self.max_retries + 1):
                try:
                    resp = await client.post(endpoint, json=payload, headers=headers)
                    if 200 <= resp.status_code < 300:
                        logger.info(
                            "email_resend_sent",
                            recipient_domain=recipient_domain,
                            subject=subject,
                            status_code=resp.status_code,
                        )
                        return EmailDispatchResult(
                            delivered=True,
                            driver="resend",
                            detail="Email berhasil dikirim melalui Resend.",
                            dev_action_url=None,
                        )
                    should_retry = resp.status_code == 429 or resp.status_code >= 500
                    last_error = f"HTTP {resp.status_code}"
                    if not should_retry or attempt >= self.max_retries:
                        raise RuntimeError(
                            sanitize_error_string(
                                f"Resend API gagal mengirim email ({last_error}).",
                                max_len=240,
                            )
                        )
                except httpx.RequestError as exc:
                    last_error = type(exc).__name__
                    if attempt >= self.max_retries:
                        raise RuntimeError(
                            sanitize_error_string(
                                f"Koneksi ke Resend API gagal ({last_error}).",
                                max_len=240,
                            )
                        ) from exc

                await asyncio.sleep(0.25 * (attempt + 1))

        raise RuntimeError(f"Resend API gagal setelah percobaan ulang ({last_error}).")


_dev_email_singleton = DevEmailProvider()


def resolve_email_provider(settings: Settings | None = None) -> BaseEmailProvider:
    cfg = settings or get_settings()
    if cfg.email_driver == "smtp":
        return SmtpEmailProvider(settings=cfg)
    if cfg.email_driver == "resend":
        if not (cfg.resend_api_key or "").strip():
            raise ValueError("RESEND_API_KEY wajib diisi ketika EMAIL_DRIVER='resend'.")
        return ResendEmailProvider(settings=cfg)
    return _dev_email_singleton


def get_email_provider() -> BaseEmailProvider:
    """FastAPI dependency penyedia EmailProvider aktif."""
    return resolve_email_provider(get_settings())
