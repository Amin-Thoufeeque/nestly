import os

from celery import Celery
from celery.schedules import crontab

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")

app = Celery("config")
app.config_from_object("django.conf:settings", namespace="CELERY")
app.autodiscover_tasks()

app.conf.beat_schedule = {
    "expire-booking-holds-every-minute": {
        "task": "apps.bookings.tasks.expire_booking_holds",
        "schedule": crontab(minute="*"),
    },
}
