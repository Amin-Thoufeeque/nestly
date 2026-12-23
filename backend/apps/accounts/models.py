
from django.contrib.auth.base_user import AbstractBaseUser, BaseUserManager
from django.core.validators import RegexValidator
from django.db import models
from django.db.models import Q
from django.utils import timezone


PHONE_REGEX = r"^[6-9][0-9]{9}$"


class UserRole(models.TextChoices):
    ADMIN = "ADMIN", "Admin"
    OWNER = "OWNER", "Owner"
    GUEST = "GUEST", "Guest"


class UserManager(BaseUserManager):
    use_in_migrations = True

    def create_user(self, email, name, phone=None, password=None, **extra_fields):
        if not email:
            raise ValueError("Email is required")

        email = self.normalize_email(email)

        user = self.model(
            email=email,
            name=name,
            phone=phone,
            **extra_fields
        )

        if password:
            user.set_password(password)
        else:
            user.set_unusable_password()
            user.password = None

        user.save(using=self._db)
        return user

    def create_superuser(self, email, name, phone, password=None, **extra_fields):
        extra_fields.update(
            role=UserRole.ADMIN,
            is_super_admin=True,
            is_active=True,
            email_verified_at=timezone.now(),
        )

        return self.create_user(
            email=email,
            name=name,
            phone=phone,
            password=password,
            **extra_fields
        )


class User(AbstractBaseUser):

    # Exclude Django's default last_login field.
    # It is not present in the Nestly DBML design.
    last_login = None

    name = models.CharField(max_length=150)

    email = models.EmailField(
        max_length=254,
        unique=True
    )

    phone = models.CharField(
        max_length=10,
        null=True,
        blank=True,
        validators=[
            RegexValidator(
                regex=PHONE_REGEX,
                message="Enter a valid 10-digit Indian mobile number."
            )
        ],
        help_text="10-digit Indian mobile number without country code (+91 is implied)."
    )

    password = models.CharField(
        max_length=255,
        null=True,
        blank=True,
        db_column="password_hash"
    )

    role = models.CharField(
        max_length=20,
        choices=UserRole.choices
    )

    is_active = models.BooleanField(default=True)

    is_super_admin = models.BooleanField(
        default=False,
        help_text="Only meaningful when role = ADMIN."
    )

    email_verified_at = models.DateTimeField(
        null=True,
        blank=True
    )

    profile_picture_url = models.CharField(
        max_length=500,
        null=True,
        blank=True
    )

    profile_picture_public_id = models.CharField(
        max_length=255,
        null=True,
        blank=True
    )

    blocked_at = models.DateTimeField(
        null=True,
        blank=True
    )

    created_by = models.ForeignKey(
        "self",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="created_admins",
        db_column="created_by_id",
        help_text="Set for admins created by another admin."
    )

    created_at = models.DateTimeField(
        default=timezone.now
    )

    updated_at = models.DateTimeField(
        auto_now=True
    )

    objects = UserManager()

    USERNAME_FIELD = "email"
    REQUIRED_FIELDS = ["name", "phone"]

    class Meta:
        db_table = "users"

        indexes = [
            models.Index(
                fields=["role", "is_active"],
                name="users_role_active_idx"
            ),
            models.Index(
                fields=["phone"],
                name="users_phone_idx"
            ),
        ]

        constraints = [
            models.CheckConstraint(
                condition=Q(phone__isnull=True) | Q(phone__regex=PHONE_REGEX),
                name="users_phone_format"
            ),
            models.CheckConstraint(
                condition=Q(is_super_admin=False) | Q(role=UserRole.ADMIN),
                name="super_admin_must_be_admin"
            ),
        ]

    def __str__(self):
        return f"{self.name} <{self.email}>"

    # Helper properties

    @property
    def is_email_verified(self):
        return self.email_verified_at is not None

    @property
    def is_blocked(self):
        return self.blocked_at is not None

    @property
    def is_admin(self):
        return self.role == UserRole.ADMIN

    # Django admin compatibility

    @property
    def is_staff(self):
        return self.is_admin and self.is_active

    @property
    def is_superuser(self):
        return self.is_admin and self.is_super_admin

    def has_perm(self, perm, obj=None):
        return self.is_active and self.is_superuser

    def has_module_perms(self, app_label):
        return self.is_active and self.is_superuser


class OTPPurpose(models.TextChoices):
    EMAIL_VERIFICATION = "EMAIL_VERIFICATION", "Email Verification"
    PASSWORD_RESET = "PASSWORD_RESET", "Password Reset"


class EmailOTP(models.Model):

    user = models.ForeignKey(
        "accounts.User",
        on_delete=models.CASCADE,
        related_name="email_otps",
        db_column="user_id"
    )

    purpose = models.CharField(
        max_length=30,
        choices=OTPPurpose.choices
    )

    code_hash = models.CharField(
        max_length=128
    )

    expires_at = models.DateTimeField()

    attempts = models.SmallIntegerField(
        default=0
    )

    used_at = models.DateTimeField(
        null=True,
        blank=True
    )

    invalidated_at = models.DateTimeField(
        null=True,
        blank=True
    )

    created_at = models.DateTimeField(
        default=timezone.now,
        editable=False
    )

    class Meta:
        db_table = "email_otps"

        indexes = [
            models.Index(
                fields=["user", "purpose", "created_at"],
                name="email_otp_user_purpose_idx"
            ),
            models.Index(
                fields=["created_at"],
                name="email_otp_created_idx"
            ),
        ]

        constraints = [
            models.CheckConstraint(
                condition=Q(attempts__gte=0) & Q(attempts__lte=5),
                name="email_otp_attempts_range"
            ),

            models.CheckConstraint(
                condition=Q(expires_at__gt=models.F("created_at")),
                name="email_otp_expiry_valid"
            ),

            models.CheckConstraint(
                condition=(
                    Q(used_at__isnull=True) |
                    Q(invalidated_at__isnull=True)
                ),
                name="email_otp_valid_state"
            ),

            models.UniqueConstraint(
                fields=["user", "purpose"],
                condition=Q(
                    used_at__isnull=True,
                    invalidated_at__isnull=True
                ),
                name="one_active_otp_per_user_purpose"
            ),
        ]

    def __str__(self):
        return f"{self.user.email} - {self.purpose}"

    @property
    def is_expired(self):
        return timezone.now() >= self.expires_at

    @property
    def is_valid(self):
        return (
            not self.is_expired
            and self.attempts < 5
            and self.used_at is None
            and self.invalidated_at is None
        )


class OwnerProfile(models.Model):

    user = models.OneToOneField(
        "accounts.User",
        on_delete=models.CASCADE,
        related_name="owner_profile",
        db_column="user_id"
    )

    bank_account_holder_encrypted = models.TextField(
        null=True,
        blank=True
    )

    bank_account_number_encrypted = models.TextField(
        null=True,
        blank=True
    )

    bank_ifsc_encrypted = models.TextField(
        null=True,
        blank=True
    )

    notification_preferences = models.JSONField(
        default=dict
    )

    created_at = models.DateTimeField(
        default=timezone.now
    )

    updated_at = models.DateTimeField(
        auto_now=True
    )

    class Meta:
        db_table = "owner_profiles"

    def __str__(self):
        return f"Owner profile - {self.user.email}"
