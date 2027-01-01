import logging
import re
from typing import Any

from django.db import transaction
from django.utils import timezone

from apps.accounts.models import OwnerProfile, UserRole
from apps.accounts.utils.encryption import decrypt_value
from apps.payments.models import LinkedAccountStatus, OwnerLinkedAccount
from .exceptions import (
    PaymentPermissionError,
    PaymentServiceError,
    RouteFeatureUnavailableError,
)
from .razorpay_client import (
    create_route_linked_account,
    create_route_stakeholder,
    fetch_route_linked_account,
    fetch_route_product_configuration,
    request_route_product_configuration,
    update_route_product_settlements,
)

logger = logging.getLogger(__name__)

PAN_REGEX = re.compile(r"^[A-Z]{5}[0-9]{4}[A-Z]$")
PIN_CODE_REGEX = re.compile(r"^[1-9][0-9]{5}$")

SUPPORTED_BUSINESS_TYPES = {
    "individual",
    "not_yet_registered",
    "proprietorship",
    "partnership",
    "private_limited",
    "public_limited",
    "llp",
    "trust",
    "society",
    "ngo",
}


def _validate_owner_user(user) -> None:
    if not user or not user.is_authenticated:
        raise PaymentPermissionError("Authentication is required.")

    if not user.is_active or user.is_blocked:
        raise PaymentPermissionError("Your account is inactive or blocked.")

    if user.role != UserRole.OWNER:
        raise PaymentPermissionError(
            "Only property owner accounts can manage Razorpay Route Linked Accounts."
        )


def _extract_decrypted_owner_bank_details(owner) -> dict[str, str]:
    """
    Decrypt stored bank details from OwnerProfile strictly in memory for Route submission.
    Never expose or log the returned values.
    """
    profile = OwnerProfile.objects.filter(user=owner).first()
    if (
        profile is None
        or not profile.bank_account_holder_encrypted
        or not profile.bank_account_number_encrypted
        or not profile.bank_ifsc_encrypted
    ):
        raise PaymentServiceError(
            "Please save your bank account details in Owner Profile before onboarding with Razorpay Route.",
            code="OWNER_BANK_DETAILS_MISSING",
        )

    beneficiary_name = (decrypt_value(profile.bank_account_holder_encrypted) or "").strip()
    account_number = (decrypt_value(profile.bank_account_number_encrypted) or "").strip()
    ifsc_code = (decrypt_value(profile.bank_ifsc_encrypted) or "").strip().upper()

    if not beneficiary_name or not account_number or not ifsc_code:
        raise PaymentServiceError(
            "Stored bank details are incomplete. Please re-save your bank details.",
            code="OWNER_BANK_DETAILS_INCOMPLETE",
        )

    return {
        "beneficiary_name": beneficiary_name,
        "account_number": account_number,
        "ifsc_code": ifsc_code,
    }


def _get_masked_bank_summary(owner) -> dict[str, Any]:
    profile = OwnerProfile.objects.filter(user=owner).first()
    if (
        profile is None
        or not profile.bank_account_number_encrypted
        or not profile.bank_ifsc_encrypted
    ):
        return {
            "has_bank_details": False,
            "masked_account_number": None,
            "masked_ifsc_code": None,
        }

    try:
        acc_num = decrypt_value(profile.bank_account_number_encrypted) or ""
        ifsc = decrypt_value(profile.bank_ifsc_encrypted) or ""
        return {
            "has_bank_details": bool(acc_num and ifsc),
            "masked_account_number": f"****{acc_num[-4:]}" if len(acc_num) >= 4 else None,
            "masked_ifsc_code": f"{ifsc[:4]}****" if len(ifsc) >= 4 else None,
        }
    except ValueError:
        return {
            "has_bank_details": False,
            "masked_account_number": None,
            "masked_ifsc_code": None,
        }


def map_provider_activation_status(
    raw_status: str,
    *,
    has_account_id: bool,
) -> tuple[str, bool]:
    """
    Map Razorpay Linked Account / Product Configuration `activation_status` or `status`
    into `(LinkedAccountStatus, transfers_enabled)` while respecting DB constraints.
    """
    normalized = (raw_status or "").strip().lower()

    if normalized in ("activated", "active") and has_account_id:
        return LinkedAccountStatus.ACTIVE, True

    if normalized in (
        "under_review",
        "needs_clarification",
        "requested",
        "created",
    ):
        return LinkedAccountStatus.UNDER_REVIEW, False

    if normalized == "rejected":
        return LinkedAccountStatus.REJECTED, False

    if normalized == "suspended":
        return LinkedAccountStatus.SUSPENDED, False

    return LinkedAccountStatus.PENDING, False


def _serialize_linked_account_status(
    owner,
    linked_account: OwnerLinkedAccount | None,
) -> dict[str, Any]:
    bank_summary = _get_masked_bank_summary(owner)
    if linked_account is None:
        return {
            "onboarded": False,
            "razorpay_account_id": None,
            "status": LinkedAccountStatus.PENDING,
            "provider_status": "",
            "transfers_enabled": False,
            "can_receive_transfers": False,
            "failure_reason": "",
            "onboarded_at": None,
            "last_synced_at": None,
            **bank_summary,
        }

    return {
        "onboarded": bool(linked_account.razorpay_account_id),
        "razorpay_account_id": linked_account.razorpay_account_id,
        "status": linked_account.status,
        "provider_status": linked_account.provider_status,
        "transfers_enabled": linked_account.transfers_enabled,
        "can_receive_transfers": linked_account.can_receive_transfers,
        "failure_reason": linked_account.failure_reason,
        "onboarded_at": linked_account.onboarded_at,
        "last_synced_at": linked_account.last_synced_at,
        **bank_summary,
    }


def onboard_owner_linked_account(
    *,
    owner,
    kyc_data: dict[str, Any],
) -> dict[str, Any]:
    """
    Create or resume Razorpay Route v2 Linked Account onboarding for an owner:
    1. Validate owner role, phone, KYC/business fields, and encrypted bank details.
    2. Create `/v2/accounts` (if not already created).
    3. Create `/v2/accounts/{id}/stakeholders` (if not already created).
    4. Request `/v2/accounts/{id}/products` (`route`) (if not already requested).
    5. Patch `/v2/accounts/{id}/products/{prd_id}` with decrypted bank settlement info.
    """
    _validate_owner_user(owner)
    bank_details = _extract_decrypted_owner_bank_details(owner)

    phone = (str(kyc_data.get("phone") or owner.phone or "")).strip()
    if not re.fullmatch(r"^[6-9][0-9]{9}$", phone):
        raise PaymentServiceError(
            "A valid 10-digit Indian mobile number is required for Razorpay Route onboarding.",
            code="INVALID_OWNER_PHONE",
        )

    business_type = str(kyc_data.get("business_type") or "individual").strip().lower()
    if business_type not in SUPPORTED_BUSINESS_TYPES:
        raise PaymentServiceError(
            f"Unsupported business_type '{business_type}'.",
            code="INVALID_BUSINESS_TYPE",
        )

    legal_business_name = str(
        kyc_data.get("legal_business_name") or owner.name
    ).strip()[:200]
    contact_name = str(kyc_data.get("contact_name") or owner.name).strip()[:150]

    pan = str(kyc_data.get("pan") or "").strip().upper()
    if not PAN_REGEX.fullmatch(pan):
        raise PaymentServiceError(
            "A valid 10-character PAN is required for Razorpay KYC verification.",
            code="INVALID_PAN",
        )

    gst = str(kyc_data.get("gst") or "").strip().upper()
    street1 = str(kyc_data.get("street1") or "").strip()
    street2 = str(kyc_data.get("street2") or "").strip() or street1
    city = str(kyc_data.get("city") or "").strip()
    state = str(kyc_data.get("state") or "").strip()
    postal_code = str(kyc_data.get("postal_code") or "").strip()

    if not street1 or not city or not state or not PIN_CODE_REGEX.fullmatch(postal_code):
        raise PaymentServiceError(
            "Complete registered Indian address (street1, city, state, 6-digit postal_code) is required.",
            code="INVALID_REGISTERED_ADDRESS",
        )

    with transaction.atomic():
        linked_account, _ = OwnerLinkedAccount.objects.select_for_update().get_or_create(
            owner=owner,
            defaults={
                "idempotency_key": f"rzp_la_owner_{owner.id}",
                "status": LinkedAccountStatus.PENDING,
            },
        )
        if linked_account.can_receive_transfers:
            return _serialize_linked_account_status(owner, linked_account)

        rzp_account_id = linked_account.razorpay_account_id or ""
        rzp_stakeholder_id = linked_account.razorpay_stakeholder_id or ""
        rzp_product_id = linked_account.razorpay_product_id or ""

    try:
        # Step 1: Create Linked Account if needed
        if not rzp_account_id:
            legal_info: dict[str, Any] = {"pan": pan}
            if gst:
                legal_info["gst"] = gst

            account_payload = {
                "email": owner.email,
                "phone": phone,
                "type": "route",
                "reference_id": f"nestly_owner_{owner.id}",
                "legal_business_name": legal_business_name,
                "business_type": business_type,
                "contact_name": contact_name,
                "profile": {
                    "category": "hospitality",
                    "subcategory": "space_rental",
                    "addresses": {
                        "registered": {
                            "street1": street1,
                            "street2": street2,
                            "city": city,
                            "state": state.upper(),
                            "postal_code": postal_code,
                            "country": "IN",
                        }
                    },
                },
                "legal_info": legal_info,
            }
            created_acc = create_route_linked_account(account_payload)
            rzp_account_id = str(created_acc.get("id") or "").strip()
            if not rzp_account_id:
                raise PaymentServiceError(
                    "Razorpay did not return a Linked Account ID.",
                    code="LINKED_ACCOUNT_CREATION_FAILED",
                )

            with transaction.atomic():
                locked = OwnerLinkedAccount.objects.select_for_update().get(owner=owner)
                locked.razorpay_account_id = rzp_account_id
                locked.provider_status = str(created_acc.get("status") or "")[:100]
                locked.status = LinkedAccountStatus.UNDER_REVIEW
                locked.transfers_enabled = False
                locked.failure_reason = ""
                locked.save(
                    update_fields=[
                        "razorpay_account_id",
                        "provider_status",
                        "status",
                        "transfers_enabled",
                        "failure_reason",
                        "updated_at",
                    ]
                )

        # Step 2: Create Stakeholder if needed
        if not rzp_stakeholder_id:
            stakeholder_payload = {
                "name": contact_name,
                "email": owner.email,
                "addresses": {
                    "residential": {
                        "street": street1,
                        "city": city,
                        "state": state,
                        "postal_code": postal_code,
                        "country": "IN",
                    }
                },
                "kyc": {"pan": pan},
            }
            stakeholder_resp = create_route_stakeholder(
                rzp_account_id,
                stakeholder_payload,
            )
            rzp_stakeholder_id = str(stakeholder_resp.get("id") or "").strip()
            if rzp_stakeholder_id:
                with transaction.atomic():
                    locked = OwnerLinkedAccount.objects.select_for_update().get(
                        owner=owner
                    )
                    locked.razorpay_stakeholder_id = rzp_stakeholder_id
                    locked.save(
                        update_fields=["razorpay_stakeholder_id", "updated_at"]
                    )

        # Step 3: Request Route Product Configuration if needed
        if not rzp_product_id:
            prd_resp = request_route_product_configuration(rzp_account_id)
            rzp_product_id = str(prd_resp.get("id") or "").strip()
            if not rzp_product_id:
                raise PaymentServiceError(
                    "Razorpay did not return a Route product configuration ID.",
                    code="ROUTE_PRODUCT_CONFIG_FAILED",
                )
            with transaction.atomic():
                locked = OwnerLinkedAccount.objects.select_for_update().get(owner=owner)
                locked.razorpay_product_id = rzp_product_id
                locked.save(update_fields=["razorpay_product_id", "updated_at"])

        # Step 4: Configure bank settlements on the Route product
        settlement_resp = update_route_product_settlements(
            rzp_account_id,
            rzp_product_id,
            {
                "settlements": {
                    "account_number": bank_details["account_number"],
                    "ifsc_code": bank_details["ifsc_code"],
                    "beneficiary_name": bank_details["beneficiary_name"],
                },
                "tnc_accepted": True,
            },
        )
    except RouteFeatureUnavailableError as exc:
        with transaction.atomic():
            locked = OwnerLinkedAccount.objects.select_for_update().get(owner=owner)
            locked.transfers_enabled = False
            locked.failure_reason = exc.message[:500]
            locked.save(
                update_fields=["transfers_enabled", "failure_reason", "updated_at"]
            )
        raise
    except PaymentServiceError as exc:
        with transaction.atomic():
            locked = OwnerLinkedAccount.objects.select_for_update().get(owner=owner)
            locked.transfers_enabled = False
            locked.failure_reason = exc.message[:500]
            locked.save(
                update_fields=["transfers_enabled", "failure_reason", "updated_at"]
            )
        raise

    raw_activation_status = str(
        settlement_resp.get("activation_status")
        or settlement_resp.get("status")
        or "under_review"
    )
    mapped_status, transfers_enabled = map_provider_activation_status(
        raw_activation_status,
        has_account_id=bool(rzp_account_id),
    )
    now = timezone.now()

    with transaction.atomic():
        locked = OwnerLinkedAccount.objects.select_for_update().get(owner=owner)
        locked.status = mapped_status
        locked.provider_status = raw_activation_status[:100]
        locked.transfers_enabled = transfers_enabled
        locked.failure_reason = ""
        locked.onboarded_at = locked.onboarded_at or now
        locked.last_synced_at = now
        locked.save(
            update_fields=[
                "status",
                "provider_status",
                "transfers_enabled",
                "failure_reason",
                "onboarded_at",
                "last_synced_at",
                "updated_at",
            ]
        )
        return _serialize_linked_account_status(owner, locked)


def sync_owner_linked_account(linked_account_id: int) -> OwnerLinkedAccount | None:
    """Synchronize an existing OwnerLinkedAccount's verification & transfer status with Razorpay."""
    account = OwnerLinkedAccount.objects.filter(id=linked_account_id).first()
    if account is None or not account.razorpay_account_id:
        return account

    try:
        if account.razorpay_product_id:
            remote_data = fetch_route_product_configuration(
                account.razorpay_account_id,
                account.razorpay_product_id,
            )
            raw_status = str(
                remote_data.get("activation_status")
                or remote_data.get("status")
                or ""
            )
        else:
            remote_data = fetch_route_linked_account(account.razorpay_account_id)
            raw_status = str(remote_data.get("status") or "")
    except PaymentServiceError as exc:
        logger.warning(
            "Linked account sync deferred for account_id=%s: %s",
            linked_account_id,
            exc,
        )
        return account

    mapped_status, transfers_enabled = map_provider_activation_status(
        raw_status,
        has_account_id=True,
    )
    now = timezone.now()

    with transaction.atomic():
        locked = OwnerLinkedAccount.objects.select_for_update().get(
            pk=linked_account_id
        )
        locked.status = mapped_status
        locked.provider_status = raw_status[:100]
        locked.transfers_enabled = transfers_enabled
        locked.last_synced_at = now
        if transfers_enabled:
            locked.failure_reason = ""
            locked.onboarded_at = locked.onboarded_at or now
        locked.save(
            update_fields=[
                "status",
                "provider_status",
                "transfers_enabled",
                "failure_reason",
                "onboarded_at",
                "last_synced_at",
                "updated_at",
            ]
        )
        return locked


def get_owner_linked_account_status(
    *,
    owner,
    sync_with_provider: bool = True,
) -> dict[str, Any]:
    """Return owner's own Linked Account status without exposing decrypted bank details."""
    _validate_owner_user(owner)
    linked_account = OwnerLinkedAccount.objects.filter(owner=owner).first()
    if (
        sync_with_provider
        and linked_account is not None
        and linked_account.razorpay_account_id
    ):
        linked_account = sync_owner_linked_account(linked_account.id)
    return _serialize_linked_account_status(owner, linked_account)
