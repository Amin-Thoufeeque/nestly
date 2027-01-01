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
    "recover-razorpay-webhooks-every-minute": {
        "task": "apps.payments.tasks.recover_unprocessed_webhooks_task",
        "schedule": crontab(minute="*"),
    },
    "reconcile-payments-and-orders-every-2-minutes": {
        "task": "apps.payments.tasks.reconcile_payments_and_orders_task",
        "schedule": crontab(minute="*/2"),
    },
    "process-and-reconcile-refunds-every-5-minutes": {
        "task": "apps.payments.tasks.process_and_reconcile_refunds_task",
        "schedule": crontab(minute="*/5"),
    },
    "complete-finished-bookings-every-5-minutes": {
        "task": "apps.payments.tasks.complete_finished_bookings_task",
        "schedule": crontab(minute="*/5"),
    },
    "process-eligible-owner-transfers-every-15-minutes": {
        "task": "apps.payments.tasks.process_eligible_owner_transfers_task",
        "schedule": crontab(minute="*/15"),
    },
    "reconcile-transfers-and-reversals-every-15-minutes": {
        "task": "apps.payments.tasks.reconcile_transfers_and_reversals_task",
        "schedule": crontab(minute="*/15"),
    },
}
