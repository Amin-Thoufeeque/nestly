from rest_framework.permissions import BasePermission

from apps.accounts.models import UserRole


class IsGuestUser(BasePermission):
    message = "Only active guest accounts can perform this operation."

    def has_permission(self, request, view):
        user = request.user
        return bool(
            user
            and user.is_authenticated
            and user.is_active
            and not user.is_blocked
            and user.role == UserRole.GUEST
        )


class IsOwnerUser(BasePermission):
    message = "Only active property owner accounts can perform this operation."

    def has_permission(self, request, view):
        user = request.user
        return bool(
            user
            and user.is_authenticated
            and user.is_active
            and not user.is_blocked
            and user.role == UserRole.OWNER
        )
