import logging
import threading
from typing import Any

import razorpay
import razorpay.errors
import requests
from django.conf import settings
from requests.adapters import HTTPAdapter

from .exceptions import (
    PaymentConfigurationError,
    PaymentGatewayTimeoutError,
    PaymentGatewayUnavailableError,
    PaymentProviderValidationError,
    PaymentSignatureInvalidError,
    RouteFeatureUnavailableError,
    WebhookSignatureInvalidError,
)

logger = logging.getLogger(__name__)

_client_lock = threading.Lock()
_cached_client: razorpay.Client | None = None
_cached_key_pair: tuple[str, str] | None = None

_ROUTE_UNAVAILABLE_HINTS = (
    "route feature is not enabled",
    "linked account",
    "feature not enabled",
    "marketplace",
    "access denied",
    "not enabled for your account",
)


class _BoundedTimeoutHTTPAdapter(HTTPAdapter):
    """Enforces bounded connect and read timeouts on all Razorpay SDK HTTP calls."""

    def __init__(self, default_timeout: tuple[float, float], *args, **kwargs):
        self._default_timeout = default_timeout
        super().__init__(*args, **kwargs)

    def send(self, request, **kwargs):
        if kwargs.get("timeout") is None:
            kwargs["timeout"] = self._default_timeout
        return super().send(request, **kwargs)


def get_public_razorpay_key_id() -> str:
    key_id = (getattr(settings, "RAZORPAY_KEY_ID", "") or "").strip()
    if not key_id:
        raise PaymentConfigurationError("RAZORPAY_KEY_ID is not configured.")
    return key_id


def get_razorpay_client() -> razorpay.Client:
    """
    Return a thread-safe, timeout-bounded Razorpay SDK client initialized from settings.
    Recreates the client automatically if settings change during tests.
    """
    global _cached_client, _cached_key_pair

    key_id = (getattr(settings, "RAZORPAY_KEY_ID", "") or "").strip()
    key_secret = (getattr(settings, "RAZORPAY_KEY_SECRET", "") or "").strip()

    if not key_id or not key_secret:
        raise PaymentConfigurationError(
            "Razorpay API credentials (RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET) are not configured."
        )

    connect_timeout = float(getattr(settings, "RAZORPAY_CONNECT_TIMEOUT_SECONDS", 3.05))
    read_timeout = float(getattr(settings, "RAZORPAY_READ_TIMEOUT_SECONDS", 10.0))

    with _client_lock:
        if _cached_client is None or _cached_key_pair != (key_id, key_secret):
            client = razorpay.Client(auth=(key_id, key_secret))
            client.enable_retry(False)
            client.set_app_details({"title": "Nestly", "version": "1.0.0"})

            adapter = _BoundedTimeoutHTTPAdapter(
                default_timeout=(connect_timeout, read_timeout)
            )
            client.session.mount("https://", adapter)
            client.session.mount("http://", adapter)

            _cached_client = client
            _cached_key_pair = (key_id, key_secret)

        return _cached_client


def reset_razorpay_client() -> None:
    """Reset the cached Razorpay client (primarily for test isolation)."""
    global _cached_client, _cached_key_pair
    with _client_lock:
        _cached_client = None
        _cached_key_pair = None


def _execute_razorpay_call(
    operation_name: str,
    fn,
    *,
    is_route_call: bool = False,
) -> Any:
    """
    Execute a Razorpay SDK operation and normalize network/provider exceptions
    without logging credentials, signatures, or sensitive financial data.
    """
    try:
        return fn()
    except requests.exceptions.Timeout as exc:
        logger.warning("Razorpay timeout during %s.", operation_name)
        raise PaymentGatewayTimeoutError() from exc
    except requests.exceptions.RequestException as exc:
        logger.error("Razorpay network error during %s: %s", operation_name, type(exc).__name__)
        raise PaymentGatewayUnavailableError() from exc
    except razorpay.errors.BadRequestError as exc:
        msg = str(exc) or "Invalid request to payment provider."
        lowered = msg.lower()
        if is_route_call and any(hint in lowered for hint in _ROUTE_UNAVAILABLE_HINTS):
            logger.warning("Razorpay Route unavailable during %s: %s", operation_name, msg)
            raise RouteFeatureUnavailableError(
                f"Razorpay Route unavailable: {msg}"
            ) from exc
        logger.warning("Razorpay BadRequestError during %s: %s", operation_name, msg)
        raise PaymentProviderValidationError(msg) from exc
    except (razorpay.errors.GatewayError, razorpay.errors.ServerError) as exc:
        logger.error("Razorpay upstream error during %s: %s", operation_name, type(exc).__name__)
        raise PaymentGatewayUnavailableError() from exc


# --------------------------------------------------
# Orders & Payments
# --------------------------------------------------


def create_razorpay_order(
    *,
    amount_paise: int,
    receipt: str,
    notes: dict[str, str] | None = None,
) -> dict[str, Any]:
    client = get_razorpay_client()
    payload = {
        "amount": int(amount_paise),
        "currency": "INR",
        "receipt": receipt,
        "partial_payment": False,
        "notes": notes or {},
    }
    return _execute_razorpay_call(
        "order.create",
        lambda: client.order.create(data=payload),
    )


def fetch_razorpay_order(razorpay_order_id: str) -> dict[str, Any]:
    client = get_razorpay_client()
    return _execute_razorpay_call(
        "order.fetch",
        lambda: client.order.fetch(razorpay_order_id),
    )


def fetch_razorpay_orders_by_receipt(receipt: str) -> list[dict[str, Any]]:
    client = get_razorpay_client()
    resp = _execute_razorpay_call(
        "order.all",
        lambda: client.order.all({"receipt": receipt, "count": 10}),
    )
    items = resp.get("items", []) if isinstance(resp, dict) else []
    return [item for item in items if item.get("receipt") == receipt]


def fetch_order_payments(razorpay_order_id: str) -> list[dict[str, Any]]:
    client = get_razorpay_client()
    resp = _execute_razorpay_call(
        "order.payments",
        lambda: client.order.payments(razorpay_order_id),
    )
    if isinstance(resp, dict):
        return resp.get("items", [])
    if isinstance(resp, list):
        return resp
    return []


def fetch_razorpay_payment(razorpay_payment_id: str) -> dict[str, Any]:
    client = get_razorpay_client()
    return _execute_razorpay_call(
        "payment.fetch",
        lambda: client.payment.fetch(razorpay_payment_id),
    )


# --------------------------------------------------
# Signature Verification
# --------------------------------------------------


def verify_checkout_signature(
    *,
    razorpay_order_id: str,
    razorpay_payment_id: str,
    razorpay_signature: str,
) -> bool:
    if not razorpay_order_id or not razorpay_payment_id or not razorpay_signature:
        raise PaymentSignatureInvalidError()

    client = get_razorpay_client()
    try:
        client.utility.verify_payment_signature(
            {
                "razorpay_order_id": razorpay_order_id,
                "razorpay_payment_id": razorpay_payment_id,
                "razorpay_signature": razorpay_signature,
            }
        )
        return True
    except razorpay.errors.SignatureVerificationError as exc:
        raise PaymentSignatureInvalidError() from exc


def verify_razorpay_webhook_signature(
    *,
    raw_body: bytes | str,
    signature: str,
) -> bool:
    webhook_secret = (getattr(settings, "RAZORPAY_WEBHOOK_SECRET", "") or "").strip()
    if not webhook_secret:
        raise PaymentConfigurationError("RAZORPAY_WEBHOOK_SECRET is not configured.")

    if not signature:
        raise WebhookSignatureInvalidError()

    body_str = (
        raw_body.decode("utf-8")
        if isinstance(raw_body, (bytes, bytearray))
        else str(raw_body)
    )

    client = get_razorpay_client()
    try:
        client.utility.verify_webhook_signature(body_str, signature, webhook_secret)
        return True
    except razorpay.errors.SignatureVerificationError as exc:
        raise WebhookSignatureInvalidError() from exc


# --------------------------------------------------
# Refunds
# --------------------------------------------------


def create_razorpay_refund(
    *,
    razorpay_payment_id: str,
    amount_paise: int,
    receipt_or_key: str,
    notes: dict[str, str] | None = None,
) -> dict[str, Any]:
    client = get_razorpay_client()
    payload = {
        "amount": int(amount_paise),
        "speed": "normal",
        "receipt": receipt_or_key[:40],
        "notes": notes or {},
    }
    return _execute_razorpay_call(
        "payment.refund",
        lambda: client.payment.refund(razorpay_payment_id, payload),
    )


def fetch_payment_refunds(razorpay_payment_id: str) -> list[dict[str, Any]]:
    client = get_razorpay_client()
    resp = _execute_razorpay_call(
        "payment.fetch_multiple_refund",
        lambda: client.payment.fetch_multiple_refund(razorpay_payment_id, {"count": 20}),
    )
    return resp.get("items", []) if isinstance(resp, dict) else []


def fetch_razorpay_refund(razorpay_refund_id: str) -> dict[str, Any]:
    client = get_razorpay_client()
    return _execute_razorpay_call(
        "refund.fetch",
        lambda: client.refund.fetch(razorpay_refund_id),
    )


# --------------------------------------------------
# Razorpay Route (Linked Accounts, Transfers, Reversals)
# --------------------------------------------------


def create_route_linked_account(payload: dict[str, Any]) -> dict[str, Any]:
    client = get_razorpay_client()
    return _execute_razorpay_call(
        "account.create",
        lambda: client.account.create(data=payload),
        is_route_call=True,
    )


def fetch_route_linked_account(razorpay_account_id: str) -> dict[str, Any]:
    client = get_razorpay_client()
    return _execute_razorpay_call(
        "account.fetch",
        lambda: client.account.fetch(razorpay_account_id),
        is_route_call=True,
    )


def create_route_stakeholder(
    razorpay_account_id: str,
    payload: dict[str, Any],
) -> dict[str, Any]:
    client = get_razorpay_client()
    return _execute_razorpay_call(
        "stakeholder.create",
        lambda: client.stakeholder.create(razorpay_account_id, data=payload),
        is_route_call=True,
    )


def request_route_product_configuration(razorpay_account_id: str) -> dict[str, Any]:
    client = get_razorpay_client()
    return _execute_razorpay_call(
        "product.requestProductConfiguration",
        lambda: client.product.requestProductConfiguration(
            razorpay_account_id,
            data={"product_name": "route", "tnc_accepted": True},
        ),
        is_route_call=True,
    )


def update_route_product_settlements(
    razorpay_account_id: str,
    razorpay_product_id: str,
    payload: dict[str, Any],
) -> dict[str, Any]:
    client = get_razorpay_client()
    return _execute_razorpay_call(
        "product.edit",
        lambda: client.product.edit(
            razorpay_account_id,
            razorpay_product_id,
            data=payload,
        ),
        is_route_call=True,
    )


def fetch_route_product_configuration(
    razorpay_account_id: str,
    razorpay_product_id: str,
) -> dict[str, Any]:
    client = get_razorpay_client()
    return _execute_razorpay_call(
        "product.fetch",
        lambda: client.product.fetch(razorpay_account_id, razorpay_product_id),
        is_route_call=True,
    )


def create_transfer_from_payment(
    *,
    razorpay_payment_id: str,
    razorpay_account_id: str,
    amount_paise: int,
    notes: dict[str, str] | None = None,
    on_hold: bool = False,
    on_hold_until: int | None = None,
) -> list[dict[str, Any]]:
    client = get_razorpay_client()
    transfer_entry: dict[str, Any] = {
        "account": razorpay_account_id,
        "amount": int(amount_paise),
        "currency": "INR",
        "notes": notes or {},
        "on_hold": bool(on_hold),
    }
    if on_hold and on_hold_until is not None:
        transfer_entry["on_hold_until"] = int(on_hold_until)

    resp = _execute_razorpay_call(
        "payment.transfer",
        lambda: client.payment.transfer(
            razorpay_payment_id,
            data={"transfers": [transfer_entry]},
        ),
        is_route_call=True,
    )
    return resp.get("items", []) if isinstance(resp, dict) else []


def fetch_payment_transfers(razorpay_payment_id: str) -> list[dict[str, Any]]:
    client = get_razorpay_client()
    resp = _execute_razorpay_call(
        "payment.transfers",
        lambda: client.payment.transfers(razorpay_payment_id),
        is_route_call=True,
    )
    return resp.get("items", []) if isinstance(resp, dict) else []


def fetch_razorpay_transfer(razorpay_transfer_id: str) -> dict[str, Any]:
    client = get_razorpay_client()
    return _execute_razorpay_call(
        "transfer.fetch",
        lambda: client.transfer.fetch(razorpay_transfer_id),
        is_route_call=True,
    )


def reverse_razorpay_transfer(
    *,
    razorpay_transfer_id: str,
    amount_paise: int,
) -> dict[str, Any]:
    client = get_razorpay_client()
    return _execute_razorpay_call(
        "transfer.reverse",
        lambda: client.transfer.reverse(
            razorpay_transfer_id,
            data={"amount": int(amount_paise)},
        ),
        is_route_call=True,
    )


def fetch_transfer_reversals(razorpay_transfer_id: str) -> list[dict[str, Any]]:
    client = get_razorpay_client()
    resp = _execute_razorpay_call(
        "transfer.reversals",
        lambda: client.transfer.reversals(razorpay_transfer_id),
        is_route_call=True,
    )
    return resp.get("items", []) if isinstance(resp, dict) else []
