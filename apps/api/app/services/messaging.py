"""Outbound messaging adapters for marketing (WhatsApp Cloud API + SMS).

WhatsApp uses Meta's Cloud API:
    POST https://graph.facebook.com/<version>/<phone_number_id>/messages

SMS uses Twilio:
    POST https://api.twilio.com/2010-04-01/Accounts/<sid>/Messages.json

When a shop has no connected provider for a channel the callers fall back to a
simulated delivery (see ``send_or_simulate``) so the UI workflows remain usable
in demo environments. Connection tests call ``send_via_connection`` directly so
misconfigured credentials surface as errors.
"""

from __future__ import annotations

import base64
import re
from dataclasses import dataclass

import httpx

from app.models import MarketingConnection

SECRET_KEYS: dict[str, set[str]] = {
    "whatsapp": {"access_token", "webhook_verify_token"},
    "sms": {"auth_token"},
}

DEFAULT_PROVIDER = {"whatsapp": "meta", "sms": "twilio"}

DEFAULT_GOOGLE_TEMPLATE = (
    "Hi {customer_name}, thank you for shopping with us! Could you take a moment "
    "to leave us a Google review? {review_link}"
)
DEFAULT_REBUY_TEMPLATE = (
    "Hi {customer_name}, it's almost time for {product_name} again! "
    "Reply to reserve yours for {predicted_date}."
)


class MessagingError(Exception):
    pass


@dataclass
class SendResult:
    ok: bool
    provider_message_id: str | None = None
    error: str | None = None
    simulated: bool = False


def secret_keys(channel: str) -> set[str]:
    return SECRET_KEYS.get(channel, set())


def mask_config(channel: str, config: dict | None) -> dict:
    """Hide secret values while keeping a short suffix for recognition."""
    masked: dict = {}
    secrets = secret_keys(channel)
    for key, value in (config or {}).items():
        if key in secrets and value:
            text = str(value)
            masked[key] = (
                ("•" * min(len(text), 8)) + text[-4:] if len(text) >= 4 else "••••"
            )
        else:
            masked[key] = value
    return masked


def merge_config(channel: str, existing: dict | None, incoming: dict | None) -> dict:
    """Keep stored secrets unless the caller supplies a real new value."""
    merged = dict(existing or {})
    secrets = secret_keys(channel)
    for key, value in (incoming or {}).items():
        if key in secrets:
            text = "" if value is None else str(value)
            if not text.strip() or text.startswith("•") or text.startswith("..."):
                continue
            merged[key] = text.strip()
        else:
            merged[key] = value
    return merged


def normalize_phone(phone: str | None) -> str:
    """Return digits with a country code (defaults to India +91)."""
    digits = re.sub(r"\D", "", phone or "")
    if not digits:
        return ""
    if len(digits) == 10:
        digits = "91" + digits
    elif len(digits) == 11 and digits.startswith("0"):
        digits = "91" + digits[1:]
    elif len(digits) == 12 and digits.startswith("91"):
        pass
    return digits


def _e164(phone: str | None) -> str:
    digits = normalize_phone(phone)
    return f"+{digits}" if digits else ""


def _simulated(to: str) -> SendResult:
    return SendResult(
        ok=True,
        provider_message_id=f"sim-{abs(hash(to)) % 10_000_000}",
        simulated=True,
    )


def connection_ready(connection: MarketingConnection | None) -> bool:
    return bool(connection and connection.status == "connected")


def send_via_connection(
    connection: MarketingConnection | None,
    channel: str,
    to: str,
    body: str,
) -> SendResult:
    """Send through a configured provider. Raises ``MessagingError`` on failure."""
    if not connection_ready(connection):
        raise MessagingError(f"{channel} is not connected for this shop")
    phone = normalize_phone(to)
    if not phone:
        raise MessagingError("Recipient phone number is missing")
    config = connection.config or {}

    if channel == "whatsapp":
        phone_number_id = str(
            config.get("phone_number_id") or connection.account_ref or ""
        )
        token = str(config.get("access_token") or "")
        if not phone_number_id or not token:
            raise MessagingError(
                "WhatsApp phone_number_id and access_token are required"
            )
        version = str(config.get("api_version") or "v20.0")
        url = f"https://graph.facebook.com/{version}/{phone_number_id}/messages"
        try:
            response = httpx.post(
                url,
                headers={"Authorization": f"Bearer {token}"},
                json={
                    "messaging_product": "whatsapp",
                    "recipient_type": "individual",
                    "to": phone,
                    "type": "text",
                    "text": {"preview_url": False, "body": body},
                },
                timeout=20,
            )
        except httpx.HTTPError as exc:
            raise MessagingError(f"WhatsApp request failed: {exc}") from exc
        if response.status_code >= 400:
            raise MessagingError(
                f"WhatsApp error {response.status_code}: {response.text[:200]}"
            )
        try:
            data = response.json()
            message_id = (
                (data.get("messages") or [{}])[0].get("id") or data.get("id") or "meta"
            )
        except ValueError:
            message_id = "meta"
        return SendResult(ok=True, provider_message_id=str(message_id))

    if channel == "sms":
        sid = str(config.get("account_sid") or "")
        token = str(config.get("auth_token") or "")
        from_number = str(config.get("from_number") or connection.phone_number or "")
        if not sid or not token or not from_number:
            raise MessagingError(
                "SMS account_sid, auth_token and from_number are required"
            )
        url = f"https://api.twilio.com/2010-04-01/Accounts/{sid}/Messages.json"
        try:
            response = httpx.post(
                url,
                data={"To": _e164(to), "From": from_number, "Body": body},
                auth=(sid, token),
                timeout=20,
            )
        except httpx.HTTPError as exc:
            raise MessagingError(f"Twilio request failed: {exc}") from exc
        if response.status_code >= 400:
            raise MessagingError(
                f"Twilio error {response.status_code}: {response.text[:200]}"
            )
        try:
            message_id = response.json().get("sid") or "twilio"
        except ValueError:
            message_id = "twilio"
        return SendResult(ok=True, provider_message_id=str(message_id))

    raise MessagingError(f"Unsupported channel: {channel}")


def send_or_simulate(
    connection: MarketingConnection | None,
    channel: str,
    to: str,
    body: str,
) -> SendResult:
    """Use the live provider when connected, otherwise simulate delivery."""
    if not connection_ready(connection):
        return _simulated(to)
    try:
        return send_via_connection(connection, channel, to, body)
    except MessagingError as exc:
        return SendResult(ok=False, error=str(exc)[:255])


def render_template(template: str, context: dict[str, object]) -> str:
    """Replace ``{placeholder}`` tokens in a message template."""
    text = template or ""
    for key, value in context.items():
        text = text.replace("{" + key + "}", "" if value is None else str(value))
    return text
