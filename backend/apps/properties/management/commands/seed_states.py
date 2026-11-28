from django.core.management.base import BaseCommand
from django.db import transaction

from apps.properties.models import State


INDIAN_STATES_AND_UTS = [
    # States
    "Andhra Pradesh",
    "Arunachal Pradesh",
    "Assam",
    "Bihar",
    "Chhattisgarh",
    "Goa",
    "Gujarat",
    "Haryana",
    "Himachal Pradesh",
    "Jharkhand",
    "Karnataka",
    "Kerala",
    "Madhya Pradesh",
    "Maharashtra",
    "Manipur",
    "Meghalaya",
    "Mizoram",
    "Nagaland",
    "Odisha",
    "Punjab",
    "Rajasthan",
    "Sikkim",
    "Tamil Nadu",
    "Telangana",
    "Tripura",
    "Uttar Pradesh",
    "Uttarakhand",
    "West Bengal",

    # Union Territories
    "Andaman and Nicobar Islands",
    "Chandigarh",
    "Dadra and Nagar Haveli and Daman and Diu",
    "Delhi",
    "Jammu and Kashmir",
    "Ladakh",
    "Lakshadweep",
    "Puducherry",
]


class Command(BaseCommand):
    help = "Seed Indian states and union territories"

    @transaction.atomic
    def handle(self, *args, **kwargs):
        states = [
            State(name=name)
            for name in INDIAN_STATES_AND_UTS
        ]

        created = State.objects.bulk_create(
            states,
            ignore_conflicts=True,
        )

        self.stdout.write(
            self.style.SUCCESS(
                f"Successfully seeded states and UTs. "
                f"New records: {len(created)}"
            )
        )
