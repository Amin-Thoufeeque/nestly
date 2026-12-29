from rest_framework import status


class BookingServiceError(Exception):
    """Base domain exception for booking operations."""

    def __init__(
        self,
        message: str,
        code: str = "BOOKING_ERROR",
        status_code: int = status.HTTP_400_BAD_REQUEST,
        meta: dict | None = None,
    ):
        super().__init__(message)
        self.message = message
        self.code = code
        self.status_code = status_code
        self.meta = meta or {}


class RedisHoldUnavailableError(BookingServiceError):
    def __init__(
        self,
        message: str = "Temporary reservation service is unavailable. Please try again shortly.",
    ):
        super().__init__(
            message=message,
            code="HOLD_SERVICE_UNAVAILABLE",
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        )


class DatesAlreadyHeldError(BookingServiceError):
    def __init__(
        self,
        message: str = "Selected dates are currently reserved or unavailable.",
    ):
        super().__init__(
            message=message,
            code="DATES_UNAVAILABLE",
            status_code=status.HTTP_409_CONFLICT,
        )


class CheckoutLockedOutError(BookingServiceError):
    def __init__(self, locked_until):
        super().__init__(
            message=(
                "Checkout is temporarily locked due to repeated incomplete or "
                "cancelled attempts. Please try again later."
            ),
            code="CHECKOUT_LOCKED_OUT",
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            meta={"locked_until": locked_until.isoformat()},
        )


class BookingPermissionError(BookingServiceError):
    def __init__(self, message: str = "You do not have permission to perform this action."):
        super().__init__(
            message=message,
            code="PERMISSION_DENIED",
            status_code=status.HTTP_403_FORBIDDEN,
        )


class BookingNotFoundError(BookingServiceError):
    def __init__(self, message: str = "Booking not found."):
        super().__init__(
            message=message,
            code="BOOKING_NOT_FOUND",
            status_code=status.HTTP_404_NOT_FOUND,
        )


class InvalidBookingStateError(BookingServiceError):
    def __init__(
        self,
        message: str = "This booking cannot be modified in its current state.",
        code: str = "INVALID_BOOKING_STATE",
    ):
        super().__init__(
            message=message,
            code=code,
            status_code=status.HTTP_409_CONFLICT,
        )
