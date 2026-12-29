import uuid
from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta
from decimal import Decimal
from unittest.mock import patch

import redis
from django.db import IntegrityError
from django.test import TestCase, TransactionTestCase, override_settings
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient

from apps.accounts.models import User, UserRole
from apps.bookings.models import Booking, BookingStatus, CheckoutLockout
from apps.bookings.services.booking_service import (
    cancel_booking_hold,
    create_booking_hold,
)
from apps.bookings.services.exceptions import (
    CheckoutLockedOutError,
    DatesAlreadyHeldError,
    RedisHoldUnavailableError,
)
from apps.bookings.services.hold_service import (
    HOLD_TTL_SECONDS,
    acquire_hold_locks,
    build_hold_keys,
    release_hold_locks,
)
from apps.bookings.services.lockout_service import (
    check_checkout_allowed,
    record_checkout_failure,
    reset_checkout_failures,
)
from apps.bookings.tasks import expire_booking_holds
from apps.core.redis_client import get_redis_client, reset_redis_client
from apps.properties.models import (
    City,
    District,
    Property,
    PropertyApproval,
    PropertyApprovalStatus,
    PropertyOperationalStatus,
    State,
)
from config.celery import app as celery_app

TEST_REDIS_URL = "redis://127.0.0.1:6379/15"


def _create_test_fixtures(suffix: str = "1"):
    owner = User.objects.create_user(
        email=f"owner_{suffix}@example.com",
        name="Property Owner",
        phone=f"987654321{suffix[-1]}" if suffix[-1].isdigit() else "9876543210",
        password="StrongPassword1!",
        role=UserRole.OWNER,
        email_verified_at=timezone.now(),
    )
    guest = User.objects.create_user(
        email=f"guest_{suffix}@example.com",
        name="Booking Guest",
        phone=f"876543210{suffix[-1]}" if suffix[-1].isdigit() else "8765432109",
        password="StrongPassword1!",
        role=UserRole.GUEST,
        email_verified_at=timezone.now(),
    )
    state, _ = State.objects.get_or_create(name="Kerala")
    district, _ = District.objects.get_or_create(state=state, name="Ernakulam")
    city, _ = City.objects.get_or_create(district=district, name="Kochi")

    prop = Property.objects.create(
        owner=owner,
        title=f"Villa {suffix}",
        description="Serene architectural stay",
        city=city,
        locality="Fort Kochi",
        full_address="123 Beach Road",
        pin_code="682001",
        latitude=Decimal("9.965800"),
        longitude=Decimal("76.242100"),
        price_per_night_paise=500000,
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
    return owner, guest, prop


@override_settings(REDIS_URL=TEST_REDIS_URL)
class RedisHoldServiceTests(TestCase):
    def setUp(self):
        reset_redis_client()
        self.redis = get_redis_client()
        self.redis.flushdb()

    def tearDown(self):
        try:
            self.redis.flushdb()
        finally:
            reset_redis_client()

    def test_acquire_hold_creates_nightly_keys_excluding_checkout_with_900s_ttl(self):
        token = str(uuid.uuid4())
        check_in = date(2026, 12, 28)
        check_out = date(2026, 12, 31)

        keys = acquire_hold_locks(10, check_in, check_out, token)

        expected_keys = [
            "nestly:hold:property_10:2026-12-28",
            "nestly:hold:property_10:2026-12-29",
            "nestly:hold:property_10:2026-12-30",
        ]
        self.assertEqual(keys, expected_keys)
        self.assertIsNone(self.redis.get("nestly:hold:property_10:2026-12-31"))

        for key in expected_keys:
            self.assertEqual(self.redis.get(key), token)
            ttl = self.redis.ttl(key)
            self.assertGreater(ttl, HOLD_TTL_SECONDS - 10)
            self.assertLessEqual(ttl, HOLD_TTL_SECONDS)

    def test_overlapping_hold_rejected_and_non_overlapping_accepted(self):
        token_1 = str(uuid.uuid4())
        token_2 = str(uuid.uuid4())
        token_3 = str(uuid.uuid4())

        acquire_hold_locks(10, date(2026, 12, 28), date(2026, 12, 31), token_1)

        with self.assertRaises(DatesAlreadyHeldError):
            acquire_hold_locks(10, date(2026, 12, 30), date(2027, 1, 2), token_2)

        # Adjacent checkout/check-in on Dec 31 is allowed.
        keys_3 = acquire_hold_locks(10, date(2026, 12, 31), date(2027, 1, 2), token_3)
        self.assertEqual(len(keys_3), 2)

    def test_atomic_acquisition_under_concurrent_requests(self):
        check_in = date(2027, 1, 10)
        check_out = date(2027, 1, 13)
        tokens = [str(uuid.uuid4()) for _ in range(8)]

        def attempt(tok):
            try:
                acquire_hold_locks(99, check_in, check_out, tok)
                return tok
            except DatesAlreadyHeldError:
                return None

        with ThreadPoolExecutor(max_workers=8) as pool:
            results = list(pool.map(attempt, tokens))

        winners = [r for r in results if r is not None]
        self.assertEqual(len(winners), 1)
        for key in build_hold_keys(99, check_in, check_out):
            self.assertEqual(self.redis.get(key), winners[0])

    def test_safe_release_only_deletes_matching_hold_token(self):
        token_owner = str(uuid.uuid4())
        token_other = str(uuid.uuid4())
        check_in = date(2027, 2, 1)
        check_out = date(2027, 2, 3)

        acquire_hold_locks(5, check_in, check_out, token_owner)

        # Wrong token cannot release.
        released_wrong = release_hold_locks(5, check_in, check_out, token_other)
        self.assertEqual(released_wrong, 0)
        self.assertEqual(
            self.redis.get("nestly:hold:property_5:2027-02-01"),
            token_owner,
        )

        # Matching token releases cleanly and is idempotent.
        released_ok = release_hold_locks(5, check_in, check_out, token_owner)
        self.assertEqual(released_ok, 2)
        self.assertEqual(release_hold_locks(5, check_in, check_out, token_owner), 0)

    def test_redis_expiration_makes_dates_available_again(self):
        token_1 = str(uuid.uuid4())
        token_2 = str(uuid.uuid4())
        check_in = date(2027, 3, 1)
        check_out = date(2027, 3, 3)

        acquire_hold_locks(7, check_in, check_out, token_1, ttl_seconds=1)
        # Simulate expiry immediately via PEXPIRE=1ms or delete after TTL check.
        for key in build_hold_keys(7, check_in, check_out):
            self.redis.delete(key)

        keys = acquire_hold_locks(7, check_in, check_out, token_2)
        self.assertEqual(len(keys), 2)

    @patch("apps.bookings.services.hold_service.get_redis_client")
    def test_redis_connection_failure_raises_unavailable_error(self, mock_get_client):
        mock_get_client.return_value.eval.side_effect = redis.ConnectionError("down")

        with self.assertRaises(RedisHoldUnavailableError):
            acquire_hold_locks(10, date(2027, 4, 1), date(2027, 4, 3), str(uuid.uuid4()))


@override_settings(REDIS_URL=TEST_REDIS_URL)
class PostgresExclusionAndRollbackTests(TransactionTestCase):
    def setUp(self):
        reset_redis_client()
        self.redis = get_redis_client()
        self.redis.flushdb()
        self.owner, self.guest, self.prop = _create_test_fixtures("1")

    def tearDown(self):
        try:
            self.redis.flushdb()
        finally:
            reset_redis_client()

    def test_exclusion_constraint_blocks_overlapping_hold_and_confirmed(self):
        check_in = timezone.localdate() + timedelta(days=5)
        check_out = check_in + timedelta(days=3)

        hold = Booking.objects.create(
            guest=self.guest,
            property=self.prop,
            owner=self.owner,
            status=BookingStatus.HOLD,
            check_in_date=check_in,
            check_out_date=check_out,
            nights=3,
            guest_count=2,
            nightly_price_paise=500000,
            total_amount_paise=1500000,
            property_title_snapshot=self.prop.title,
            hold_expires_at=timezone.now() + timedelta(minutes=15),
        )

        # Overlapping HOLD is rejected by PostgreSQL exclusion constraint.
        with self.assertRaises(IntegrityError):
            Booking.objects.create(
                guest=self.guest,
                property=self.prop,
                owner=self.owner,
                status=BookingStatus.HOLD,
                check_in_date=check_in + timedelta(days=1),
                check_out_date=check_out + timedelta(days=1),
                nights=3,
                guest_count=2,
                nightly_price_paise=500000,
                total_amount_paise=1500000,
                property_title_snapshot=self.prop.title,
                hold_expires_at=timezone.now() + timedelta(minutes=15),
            )

        # Transition to CONFIRMED still blocks overlapping CONFIRMED.
        hold.status = BookingStatus.CONFIRMED
        hold.confirmed_at = timezone.now()
        hold.save()

        with self.assertRaises(IntegrityError):
            Booking.objects.create(
                guest=self.guest,
                property=self.prop,
                owner=self.owner,
                status=BookingStatus.CONFIRMED,
                check_in_date=check_in,
                check_out_date=check_out,
                nights=3,
                guest_count=2,
                nightly_price_paise=500000,
                total_amount_paise=1500000,
                property_title_snapshot=self.prop.title,
                hold_expires_at=timezone.now() + timedelta(minutes=15),
            )

    def test_adjacent_and_expired_or_cancelled_bookings_allowed(self):
        check_in = timezone.localdate() + timedelta(days=10)
        check_out = check_in + timedelta(days=3)

        expired = Booking.objects.create(
            guest=self.guest,
            property=self.prop,
            owner=self.owner,
            status=BookingStatus.EXPIRED,
            check_in_date=check_in,
            check_out_date=check_out,
            nights=3,
            guest_count=2,
            nightly_price_paise=500000,
            total_amount_paise=1500000,
            property_title_snapshot=self.prop.title,
            hold_expires_at=timezone.now() - timedelta(minutes=1),
            expired_at=timezone.now(),
        )
        cancelled = Booking.objects.create(
            guest=self.guest,
            property=self.prop,
            owner=self.owner,
            status=BookingStatus.CANCELLED,
            check_in_date=check_in,
            check_out_date=check_out,
            nights=3,
            guest_count=2,
            nightly_price_paise=500000,
            total_amount_paise=1500000,
            property_title_snapshot=self.prop.title,
            hold_expires_at=timezone.now() + timedelta(minutes=10),
            cancelled_at=timezone.now(),
        )
        self.assertIsNotNone(expired.id)
        self.assertIsNotNone(cancelled.id)

        # Active hold on same dates succeeds because previous are EXPIRED/CANCELLED.
        active = Booking.objects.create(
            guest=self.guest,
            property=self.prop,
            owner=self.owner,
            status=BookingStatus.HOLD,
            check_in_date=check_in,
            check_out_date=check_out,
            nights=3,
            guest_count=2,
            nightly_price_paise=500000,
            total_amount_paise=1500000,
            property_title_snapshot=self.prop.title,
            hold_expires_at=timezone.now() + timedelta(minutes=15),
        )
        # Adjacent booking starting on check_out succeeds.
        adjacent = Booking.objects.create(
            guest=self.guest,
            property=self.prop,
            owner=self.owner,
            status=BookingStatus.HOLD,
            check_in_date=check_out,
            check_out_date=check_out + timedelta(days=2),
            nights=2,
            guest_count=2,
            nightly_price_paise=500000,
            total_amount_paise=1000000,
            property_title_snapshot=self.prop.title,
            hold_expires_at=timezone.now() + timedelta(minutes=15),
        )
        self.assertIsNotNone(active.id)
        self.assertIsNotNone(adjacent.id)

    @patch("apps.bookings.services.booking_service.acquire_hold_locks")
    def test_db_transaction_rolls_back_when_redis_fails(self, mock_acquire):
        mock_acquire.side_effect = RedisHoldUnavailableError()
        check_in = timezone.localdate() + timedelta(days=20)
        check_out = check_in + timedelta(days=2)

        with self.assertRaises(RedisHoldUnavailableError):
            create_booking_hold(
                guest=self.guest,
                property_id=self.prop.id,
                check_in_date=check_in,
                check_out_date=check_out,
                guest_count=2,
            )

        self.assertEqual(Booking.objects.count(), 0)


@override_settings(REDIS_URL=TEST_REDIS_URL)
class CeleryExpirationAndLockoutTests(TransactionTestCase):
    def setUp(self):
        reset_redis_client()
        self.redis = get_redis_client()
        self.redis.flushdb()
        self.owner, self.guest, self.prop = _create_test_fixtures("2")

    def tearDown(self):
        try:
            self.redis.flushdb()
        finally:
            reset_redis_client()

    def test_celery_task_is_registered_and_discoverable(self):
        celery_app.autodiscover_tasks(force=True)
        self.assertIn("apps.bookings.tasks.expire_booking_holds", celery_app.tasks)

    def test_expire_booking_holds_transitions_only_overdue_holds_and_is_idempotent(self):
        base = timezone.localdate() + timedelta(days=15)
        overdue_in, overdue_out = base, base + timedelta(days=2)
        active_in, active_out = base + timedelta(days=3), base + timedelta(days=5)
        conf_in, conf_out = base + timedelta(days=6), base + timedelta(days=8)
        canc_in, canc_out = base + timedelta(days=9), base + timedelta(days=11)

        overdue = Booking.objects.create(
            guest=self.guest,
            property=self.prop,
            owner=self.owner,
            status=BookingStatus.HOLD,
            check_in_date=overdue_in,
            check_out_date=overdue_out,
            nights=2,
            guest_count=2,
            nightly_price_paise=500000,
            total_amount_paise=1000000,
            property_title_snapshot=self.prop.title,
            hold_expires_at=timezone.now() - timedelta(minutes=2),
        )
        acquire_hold_locks(self.prop.id, overdue_in, overdue_out, str(overdue.hold_token))

        active = Booking.objects.create(
            guest=self.guest,
            property=self.prop,
            owner=self.owner,
            status=BookingStatus.HOLD,
            check_in_date=active_in,
            check_out_date=active_out,
            nights=2,
            guest_count=2,
            nightly_price_paise=500000,
            total_amount_paise=1000000,
            property_title_snapshot=self.prop.title,
            hold_expires_at=timezone.now() + timedelta(minutes=10),
        )
        confirmed = Booking.objects.create(
            guest=self.guest,
            property=self.prop,
            owner=self.owner,
            status=BookingStatus.CONFIRMED,
            check_in_date=conf_in,
            check_out_date=conf_out,
            nights=2,
            guest_count=2,
            nightly_price_paise=500000,
            total_amount_paise=1000000,
            property_title_snapshot=self.prop.title,
            hold_expires_at=timezone.now() - timedelta(minutes=5),
            confirmed_at=timezone.now() - timedelta(minutes=6),
        )
        cancelled = Booking.objects.create(
            guest=self.guest,
            property=self.prop,
            owner=self.owner,
            status=BookingStatus.CANCELLED,
            check_in_date=canc_in,
            check_out_date=canc_out,
            nights=2,
            guest_count=2,
            nightly_price_paise=500000,
            total_amount_paise=1000000,
            property_title_snapshot=self.prop.title,
            hold_expires_at=timezone.now() - timedelta(minutes=5),
            cancelled_at=timezone.now() - timedelta(minutes=6),
        )

        expired_count = expire_booking_holds()
        self.assertEqual(expired_count, 1)

        overdue.refresh_from_db()
        active.refresh_from_db()
        confirmed.refresh_from_db()
        cancelled.refresh_from_db()

        self.assertEqual(overdue.status, BookingStatus.EXPIRED)
        self.assertIsNotNone(overdue.expired_at)
        self.assertEqual(active.status, BookingStatus.HOLD)
        self.assertEqual(confirmed.status, BookingStatus.CONFIRMED)
        self.assertEqual(cancelled.status, BookingStatus.CANCELLED)

        for key in build_hold_keys(self.prop.id, overdue_in, overdue_out):
            self.assertIsNone(self.redis.get(key))

        lockout = CheckoutLockout.objects.get(user=self.guest)
        self.assertEqual(lockout.consecutive_failures, 1)

        # Retried task does not double-increment failures.
        self.assertEqual(expire_booking_holds(), 0)
        lockout.refresh_from_db()
        self.assertEqual(lockout.consecutive_failures, 1)

    def test_three_failures_trigger_one_hour_lockout_and_reset_works(self):
        for _ in range(3):
            lockout = record_checkout_failure(self.guest)

        self.assertEqual(lockout.consecutive_failures, 3)
        self.assertIsNotNone(lockout.locked_until)
        self.assertGreater(lockout.locked_until, timezone.now() + timedelta(minutes=55))

        with self.assertRaises(CheckoutLockedOutError):
            check_checkout_allowed(self.guest)

        reset_checkout_failures(self.guest)
        check_checkout_allowed(self.guest)


@override_settings(REDIS_URL=TEST_REDIS_URL)
class BookingHoldAPITests(TransactionTestCase):
    def setUp(self):
        reset_redis_client()
        self.redis = get_redis_client()
        self.redis.flushdb()
        self.owner, self.guest, self.prop = _create_test_fixtures("3")
        self.other_guest = User.objects.create_user(
            email="other_guest@example.com",
            name="Other Guest",
            phone="7654321098",
            password="StrongPassword1!",
            role=UserRole.GUEST,
            email_verified_at=timezone.now(),
        )
        self.client = APIClient()

    def tearDown(self):
        try:
            self.redis.flushdb()
        finally:
            reset_redis_client()

    def test_unauthenticated_cannot_create_hold(self):
        check_in = (timezone.localdate() + timedelta(days=5)).isoformat()
        check_out = (timezone.localdate() + timedelta(days=7)).isoformat()
        res = self.client.post(
            "/api/bookings/holds/",
            {
                "property_id": self.prop.id,
                "check_in_date": check_in,
                "check_out_date": check_out,
                "guest_count": 2,
            },
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_authenticated_guest_can_create_check_and_cancel_hold(self):
        self.client.force_authenticate(user=self.guest)
        check_in = (timezone.localdate() + timedelta(days=5)).isoformat()
        check_out = (timezone.localdate() + timedelta(days=8)).isoformat()

        res = self.client.post(
            "/api/bookings/holds/",
            {
                "property_id": self.prop.id,
                "check_in_date": check_in,
                "check_out_date": check_out,
                "guest_count": 2,
                "cancellation_policy_accepted": True,
            },
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        booking_data = res.data["booking"]
        self.assertEqual(booking_data["status"], BookingStatus.HOLD)
        self.assertEqual(booking_data["nights"], 3)
        self.assertEqual(booking_data["total_amount_paise"], 1500000)
        self.assertNotIn("hold_token", booking_data)

        booking_id = booking_data["id"]

        # Other guest cannot cancel.
        self.client.force_authenticate(user=self.other_guest)
        other_cancel = self.client.post(f"/api/bookings/{booking_id}/cancel/")
        self.assertEqual(other_cancel.status_code, status.HTTP_403_FORBIDDEN)

        # Owner of booking can view and cancel.
        self.client.force_authenticate(user=self.guest)
        detail = self.client.get(f"/api/bookings/{booking_id}/")
        self.assertEqual(detail.status_code, status.HTTP_200_OK)

        cancel_res = self.client.post(f"/api/bookings/{booking_id}/cancel/")
        self.assertEqual(cancel_res.status_code, status.HTTP_200_OK)
        self.assertEqual(cancel_res.data["booking"]["status"], BookingStatus.CANCELLED)

    def test_invalid_dates_and_guest_counts_rejected(self):
        self.client.force_authenticate(user=self.guest)
        past_date = (timezone.localdate() - timedelta(days=1)).isoformat()
        future_date = (timezone.localdate() + timedelta(days=2)).isoformat()

        bad_dates = self.client.post(
            "/api/bookings/holds/",
            {
                "property_id": self.prop.id,
                "check_in_date": past_date,
                "check_out_date": future_date,
                "guest_count": 2,
            },
            format="json",
        )
        self.assertEqual(bad_dates.status_code, status.HTTP_400_BAD_REQUEST)

        bad_guests = self.client.post(
            "/api/bookings/holds/",
            {
                "property_id": self.prop.id,
                "check_in_date": future_date,
                "check_out_date": (timezone.localdate() + timedelta(days=4)).isoformat(),
                "guest_count": 99,
            },
            format="json",
        )
        self.assertEqual(bad_guests.status_code, status.HTTP_400_BAD_REQUEST)

    def test_locked_out_guest_cannot_create_hold(self):
        for _ in range(3):
            record_checkout_failure(self.guest)

        self.client.force_authenticate(user=self.guest)
        check_in = (timezone.localdate() + timedelta(days=12)).isoformat()
        check_out = (timezone.localdate() + timedelta(days=14)).isoformat()

        res = self.client.post(
            "/api/bookings/holds/",
            {
                "property_id": self.prop.id,
                "check_in_date": check_in,
                "check_out_date": check_out,
                "guest_count": 2,
            },
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_429_TOO_MANY_REQUESTS)
        self.assertEqual(res.data["error"]["code"], "CHECKOUT_LOCKED_OUT")
