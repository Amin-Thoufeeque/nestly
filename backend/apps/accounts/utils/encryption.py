# apps/accounts/utils/encryption.py

from cryptography.fernet import Fernet, InvalidToken
from django.conf import settings
from django.core.exceptions import ImproperlyConfigured


def get_fernet():
    key = getattr(settings, "BANK_ENCRYPTION_KEY", None)

    if not key:
        raise ImproperlyConfigured(
            "BANK_ENCRYPTION_KEY is not configured."
        )

    try:
        return Fernet(key.encode("utf-8"))

    except (ValueError, TypeError) as exc:
        raise ImproperlyConfigured(
            "BANK_ENCRYPTION_KEY is invalid. "
            "Generate a valid Fernet key."
        ) from exc


def encrypt_value(value: str) -> str | None:
    if value is None:
        return None

    if not isinstance(value, str):
        raise TypeError("Value must be a string.")

    return get_fernet().encrypt(
        value.encode("utf-8")
    ).decode("utf-8")


def decrypt_value(value: str) -> str | None:
    if value is None:
        return None

    try:
        return get_fernet().decrypt(
            value.encode("utf-8")
        ).decode("utf-8")

    except InvalidToken as exc:
        raise ValueError(
            "Unable to decrypt stored bank information. "
            "Verify that the correct encryption key is configured."
        ) from exc
