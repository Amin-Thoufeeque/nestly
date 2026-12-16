import re
from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import serializers


NAME_REGEX = re.compile(r"^[A-Za-z\s]+$")
UPPERCASE_REGEX = re.compile(r"[A-Z]")
LOWERCASE_REGEX = re.compile(r"[a-z]")
DIGIT_REGEX = re.compile(r"\d")
SYMBOL_REGEX = re.compile(r"[^A-Za-z0-9\s]")


def validate_person_name(value):
    cleaned = (value or "").strip()

    if not cleaned:
        raise serializers.ValidationError("Name cannot be empty.")

    if not NAME_REGEX.fullmatch(cleaned):
        raise serializers.ValidationError(
            "Name must contain only letters and spaces (no numbers or symbols)."
        )

    return cleaned


def get_strong_password_errors(password):
    errors = []

    if len(password) < 8:
        errors.append("Password must be at least 8 characters long.")
    if not UPPERCASE_REGEX.search(password):
        errors.append("Password must contain at least one uppercase letter.")
    if not LOWERCASE_REGEX.search(password):
        errors.append("Password must contain at least one lowercase letter.")
    if not DIGIT_REGEX.search(password):
        errors.append("Password must contain at least one number.")
    if not SYMBOL_REGEX.search(password):
        errors.append("Password must contain at least one special character.")

    return errors


class StrongPasswordValidator:
    """Enforce uppercase, lowercase, digit, and special character requirements."""

    def validate(self, password, user=None):
        errors = get_strong_password_errors(password)
        if errors:
            raise DjangoValidationError(errors, code="password_too_weak")

    def get_help_text(self):
        return (
            "Your password must be at least 8 characters long and include "
            "uppercase, lowercase, a number, and a special character."
        )
