import hashlib
import hmac
from datetime import date, timedelta
from decimal import Decimal

from cryptography.fernet import Fernet
from django.utils import timezone

from apps.accounts.models import OwnerProfile, User, UserRole
from apps.accounts.utils.encryption import encrypt_value
from apps.bookings.services.booking_service import create_booking_hold
from apps.properties.models import (
    City,
    District,
    Property,
    PropertyApproval,
    PropertyApprovalStatus,
    PropertyOperationalStatus,
    State,
)

TEST_RAZORPAY_KEY_ID = "rzp_test_nestly_key123"
TEST_RAZORPAY_KEY_SECRET = "rzp_test_nestly_secret456"
TEST_RAZORPAY_WEBHOOK_SECRET = "rzp_wh_secret_789"
TEST_REDIS_URL = "redis://127.0.0.1:6379/15"
TEST_FERNET_KEY = Fernet.generate_key().decode("utf-8")


def make_checkout_signature(
    order_id: str,
    payment_id: str,
    secret: str = TEST_RAZORPAY_KEY_SECRET,
) -> str:
    msg = f"{order_id}|{payment_id}".encode("utf-8")
    return hmac.new(secret.encode("utf-8"), msg, hashlib.sha256).hexdigest()


def make_webhook_signature(
    raw_body: bytes,
    secret: str = TEST_RAZORPAY_WEBHOOK_SECRET,
) -> str:
    return hmac.new(secret.encode("utf-8"), raw_body, hashlib.sha256).hexdigest()


def create_booking_fixtures(
    suffix: str = "1",
    *,
    price_per_night_paise: int = 500_000,
    nights: int = 2,
    days_until_checkin: int = 10,
    policy_accepted: bool = True,
):
    digits = "".join(ch for ch in suffix if ch.isdigit()) or "1"
    d = digits[-2:].zfill(2)

    owner = User.objects.create_user(
        email=f"pay_owner_{suffix}@example.com",
        name=f"Owner {suffix}",
        phone=f"98765432{d}",
        password="StrongPassword1!",
        role=UserRole.OWNER,
        email_verified_at=timezone.now(),
    )
    OwnerProfile.objects.create(
        user=owner,
        bank_account_holder_encrypted=encrypt_value(f"Owner {suffix}"),
        bank_account_number_encrypted=encrypt_value("123456789012"),
        bank_ifsc_encrypted=encrypt_value("HDFC0001234"),
    )

    guest = User.objects.create_user(
        email=f"pay_guest_{suffix}@example.com",
        name=f"Guest {suffix}",
        phone=f"87654321{d}",
        password="StrongPassword1!",
        role=UserRole.GUEST,
        email_verified_at=timezone.now(),
    )

    other_guest = User.objects.create_user(
        email=f"pay_other_{suffix}@example.com",
        name=f"Other {suffix}",
        phone=f"76543210{d}",
        password="StrongPassword1!",
        role=UserRole.GUEST,
        email_verified_at=timezone.now(),
    )

    state, _ = State.objects.get_or_create(name="Karnataka")
    district, _ = District.objects.get_or_create(state=state, name="Kodagu")
    city, _ = City.objects.get_or_create(district=district, name="Madikeri")

    prop = Property.objects.create(
        owner=owner,
        title=f"Sanctuary {suffix}",
        description="Quiet modernist forest retreat",
        city=city,
        locality="Coorg Hills",
        full_address="10 Forest Ridge",
        pin_code="571201",
        latitude=Decimal("12.424400"),
        longitude=Decimal("75.738200"),
        price_per_night_paise=price_per_night_paise,
        max_guests=4,
        bedrooms=2,
        beds=2,
        bathrooms=2,
        operational_status=PropertyOperationalStatus.ACTIVE,
    )
    PropertyApproval.objects.create(
        property=prop,
        status=PropertyApprovalStatus.APPROVED,
    )

    check_in: date = timezone.localdate() + timedelta(days=days_until_checkin)
    check_out: date = check_in + timedelta(days=nights)

    booking = create_booking_hold(
        guest=guest,
        property_id=prop.id,
        check_in_date=check_in,
        check_out_date=check_out,
        guest_count=2,
        cancellation_policy_accepted=policy_accepted,
    )

    return {
        "owner": owner,
        "guest": guest,
        "other_guest": other_guest,
        "property": prop,
        "booking": booking,
    }
