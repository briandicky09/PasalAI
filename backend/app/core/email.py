import asyncio
import smtplib
from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from email.message import EmailMessage

from app.core.config import Settings, get_settings
from app.core.logging import get_logger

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


class BaseEmailProvider(ABC):
    """Abstraksi layanan email untuk pemulihan kata sandi dan undangan workspace."""

    @abstractmethod
    async def send_email(
        self,
        *,
        to_email: str,
        subject: str,
        body_text: str,
        action_url: str | None = None,
    ) -> EmailDispatchResult: ...


class DevEmailProvider(BaseEmailProvider):
    """Adapter lokal development: mencatat email tanpa mengklaim pengiriman SMTP nyata."""

    def __init__(self) -> None:
        self.outbox: list[OutboundEmailRecord] = []

    async def send_email(
        self,
        *,
        to_email: str,
        subject: str,
        body_text: str,
        action_url: str | None = None,
    ) -> EmailDispatchResult:
        self.outbox.append(
            OutboundEmailRecord(
                to_email=to_email,
                subject=subject,
                body_text=body_text,
                action_url=action_url,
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

    def _send_sync(self, to_email: str, subject: str, body_text: str) -> None:
        msg = EmailMessage()
        msg["From"] = self.settings.smtp_from_email
        msg["To"] = to_email
        msg["Subject"] = subject
        msg.set_content(body_text)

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
    ) -> EmailDispatchResult:
        await asyncio.to_thread(self._send_sync, to_email, subject, body_text)
        return EmailDispatchResult(
            delivered=True,
            driver="smtp",
            detail="Email berhasil dikirim melalui SMTP.",
            dev_action_url=None,
        )


_dev_email_singleton = DevEmailProvider()


def resolve_email_provider(settings: Settings | None = None) -> BaseEmailProvider:
    cfg = settings or get_settings()
    if cfg.email_driver == "smtp":
        return SmtpEmailProvider(settings=cfg)
    return _dev_email_singleton


def get_email_provider() -> BaseEmailProvider:
    """FastAPI dependency penyedia EmailProvider aktif."""
    return resolve_email_provider(get_settings())
