from decimal import Decimal, InvalidOperation


def clean(value: object) -> str:
    return ("" if value is None else str(value)).strip()


def to_decimal(value: object, default: str = "0") -> Decimal:
    text = clean(value).replace(",", "")
    if not text:
        return Decimal(default)
    try:
        return Decimal(text)
    except InvalidOperation:
        return Decimal(default)


def to_int(value: object, default: int = 0) -> int:
    text = clean(value)
    if not text:
        return default
    try:
        return int(Decimal(text))
    except InvalidOperation:
        return default


def normalize_phone(value: object) -> str | None:
    """Store digits only; normalise Indian numbers to the last 10 digits."""
    digits = "".join(ch for ch in clean(value) if ch.isdigit())
    if not digits:
        return None
    if len(digits) > 10:
        return digits[-10:]
    return digits


def text_or_none(value: object) -> str | None:
    text = clean(value)
    return text or None
