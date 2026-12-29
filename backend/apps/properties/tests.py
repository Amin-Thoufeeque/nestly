from datetime import timedelta
from decimal import Decimal

from django.test import TestCase
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient

from apps.accounts.models import User, UserRole
from apps.bookings.models import Booking, BookingStatus
from apps.properties.models import (
    City,
    District,
    Property,
    PropertyApproval,
    PropertyApprovalStatus,
    PropertyBlock,
    PropertyOperationalStatus,
    State,
)


class GuestPropertyListTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.owner = User.objects.create_user(
            email="owner_prop@example.com",
            name="Owner",
            phone="9876543210",
            password="StrongPassword1!",
            role=UserRole.OWNER,
            email_verified_at=timezone.now(),
        )
        self.admin = User.objects.create_user(
            email="admin_prop@example.com",
            name="Admin",
            phone="9876543211",
            password="StrongPassword1!",
            role=UserRole.ADMIN,
            email_verified_at=timezone.now(),
        )
        state = State.objects.create(name="Kerala")
        district = District.objects.create(state=state, name="Ernakulam")
        self.city = City.objects.create(district=district, name="Kochi")

        # 3 approved, active, unblocked properties
        self.approved_props = []
        for idx in range(1, 4):
            prop = self._create_property(
                title=f"Approved Sanctuary {idx}",
                locality="Fort Kochi" if idx != 3 else "Munnar",
                operational_status=PropertyOperationalStatus.ACTIVE,
                approval_status=PropertyApprovalStatus.APPROVED,
            )
            self.approved_props.append(prop)

        # Pending property (excluded)
        self._create_property(
            title="Pending Villa",
            locality="Fort Kochi",
            operational_status=PropertyOperationalStatus.ACTIVE,
            approval_status=PropertyApprovalStatus.PENDING,
        )

        # Rejected property (excluded)
        self._create_property(
            title="Rejected Villa",
            locality="Fort Kochi",
            operational_status=PropertyOperationalStatus.ACTIVE,
            approval_status=PropertyApprovalStatus.REJECTED,
        )

        # Inactive approved property (excluded)
        self._create_property(
            title="Inactive Villa",
            locality="Fort Kochi",
            operational_status=PropertyOperationalStatus.INACTIVE,
            approval_status=PropertyApprovalStatus.APPROVED,
        )

        # Blocked approved property (excluded)
        blocked_prop = self._create_property(
            title="Blocked Villa",
            locality="Fort Kochi",
            operational_status=PropertyOperationalStatus.ACTIVE,
            approval_status=PropertyApprovalStatus.APPROVED,
        )
        PropertyBlock.objects.create(
            property=blocked_prop,
            blocked_by=self.admin,
            reason="Policy violation",
        )

    def _create_property(
        self,
        *,
        title: str,
        locality: str,
        operational_status: str,
        approval_status: str,
    ) -> Property:
        prop = Property.objects.create(
            owner=self.owner,
            title=title,
            description="Architectural retreat",
            city=self.city,
            locality=locality,
            full_address="123 Coastal Road",
            pin_code="682001",
            latitude=Decimal("9.965800"),
            longitude=Decimal("76.242100"),
            price_per_night_paise=450000,
            max_guests=4,
            bedrooms=2,
            beds=2,
            bathrooms=2,
            operational_status=operational_status,
        )
        PropertyApproval.objects.create(
            property=prop,
            status=approval_status,
        )
        return prop

    def test_public_endpoint_returns_only_approved_active_unblocked_with_pagination(self):
        res_page_1 = self.client.get("/api/properties/public/?page=1&page_size=2")
        self.assertEqual(res_page_1.status_code, status.HTTP_200_OK)
        self.assertEqual(res_page_1.data["count"], 3)
        self.assertIsNotNone(res_page_1.data["next"])
        self.assertIsNone(res_page_1.data["previous"])
        self.assertEqual(len(res_page_1.data["results"]), 2)

        res_page_2 = self.client.get("/api/properties/public/?page=2&page_size=2")
        self.assertEqual(res_page_2.status_code, status.HTTP_200_OK)
        self.assertEqual(res_page_2.data["count"], 3)
        self.assertIsNone(res_page_2.data["next"])
        self.assertIsNotNone(res_page_2.data["previous"])
        self.assertEqual(len(res_page_2.data["results"]), 1)

        all_titles = {
            item["title"]
            for item in res_page_1.data["results"] + res_page_2.data["results"]
        }
        self.assertEqual(
            all_titles,
            {
                "Approved Sanctuary 1",
                "Approved Sanctuary 2",
                "Approved Sanctuary 3",
            },
        )

    def test_public_endpoint_supports_search_filter(self):
        res = self.client.get("/api/properties/public/?search=Munnar")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data["count"], 1)
        self.assertEqual(res.data["results"][0]["title"], "Approved Sanctuary 3")

    def test_property_detail_returns_active_hold_and_confirmed_booked_dates(self):
        guest = User.objects.create_user(
            email="guest_detail@example.com",
            name="Guest",
            phone="8765432109",
            password="StrongPassword1!",
            role=UserRole.GUEST,
            email_verified_at=timezone.now(),
        )
        prop = self.approved_props[0]
        base = timezone.localdate() + timedelta(days=5)

        # Active HOLD (should appear)
        Booking.objects.create(
            guest=guest,
            property=prop,
            owner=self.owner,
            status=BookingStatus.HOLD,
            check_in_date=base,
            check_out_date=base + timedelta(days=2),
            nights=2,
            guest_count=2,
            nightly_price_paise=450000,
            total_amount_paise=900000,
            property_title_snapshot=prop.title,
            hold_expires_at=timezone.now() + timedelta(minutes=10),
        )
        # CONFIRMED (should appear)
        Booking.objects.create(
            guest=guest,
            property=prop,
            owner=self.owner,
            status=BookingStatus.CONFIRMED,
            check_in_date=base + timedelta(days=4),
            check_out_date=base + timedelta(days=6),
            nights=2,
            guest_count=2,
            nightly_price_paise=450000,
            total_amount_paise=900000,
            property_title_snapshot=prop.title,
            hold_expires_at=timezone.now() + timedelta(minutes=10),
            confirmed_at=timezone.now(),
        )
        # Overdue HOLD (should be excluded)
        Booking.objects.create(
            guest=guest,
            property=prop,
            owner=self.owner,
            status=BookingStatus.HOLD,
            check_in_date=base + timedelta(days=8),
            check_out_date=base + timedelta(days=10),
            nights=2,
            guest_count=2,
            nightly_price_paise=450000,
            total_amount_paise=900000,
            property_title_snapshot=prop.title,
            hold_expires_at=timezone.now() - timedelta(minutes=1),
        )
        # CANCELLED (should be excluded)
        Booking.objects.create(
            guest=guest,
            property=prop,
            owner=self.owner,
            status=BookingStatus.CANCELLED,
            check_in_date=base + timedelta(days=12),
            check_out_date=base + timedelta(days=14),
            nights=2,
            guest_count=2,
            nightly_price_paise=450000,
            total_amount_paise=900000,
            property_title_snapshot=prop.title,
            hold_expires_at=timezone.now() + timedelta(minutes=10),
            cancelled_at=timezone.now(),
        )

        res = self.client.get(f"/api/properties/{prop.id}/")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(res.data["booked_dates"]), 2)
        self.assertEqual(res.data["booked_dates"][0]["status"], BookingStatus.HOLD)
        self.assertEqual(res.data["booked_dates"][1]["status"], BookingStatus.CONFIRMED)
