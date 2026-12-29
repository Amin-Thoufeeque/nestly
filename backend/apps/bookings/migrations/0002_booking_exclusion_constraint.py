from django.contrib.postgres.operations import BtreeGistExtension
from django.db import migrations


class Migration(migrations.Migration):

    dependencies = [
        ("bookings", "0001_initial"),
    ]

    operations = [
        BtreeGistExtension(),
        migrations.RunSQL(
            sql="""
                ALTER TABLE bookings
                ADD CONSTRAINT prevent_booking_overlap
                EXCLUDE USING gist (
                    property_id WITH =,
                    daterange(check_in_date, check_out_date, '[)') WITH &&
                )
                WHERE (status IN ('HOLD', 'CONFIRMED'));
            """,
            reverse_sql="""
                ALTER TABLE bookings
                DROP CONSTRAINT IF EXISTS prevent_booking_overlap;
            """,
        ),
    ]
