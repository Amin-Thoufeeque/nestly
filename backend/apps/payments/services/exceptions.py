from rest_framework import status


class PaymentServiceError(Exception):
    """Base domain exception for payment, refund, webhook, and Route operations."""

    def __init__(
        self,
        message: str,
        code: str = "PAYMENT_ERROR",
        status_code: int = status.HTTP_400_BAD_REQUEST,
        meta: dict | None = None,
    ):
        super().__init__(message)
        self.message = message
        self.code = code
        self.status_code = status_code
        self.meta = meta or {}


class PaymentConfigurationError(PaymentServiceError):
    def __init__(
        self,
        message: str = "Payment gateway is not configured on the server.",
    ):
        super().__init__(
            message=message,
            code="PAYMENT_GATEWAY_NOT_CONFIGURED",
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        )


class PaymentGatewayTimeoutError(PaymentServiceError):
    def __init__(
        self,
        message: str = "Payment gateway request timed out. We are reconciling the status.",
    ):
        super().__init__(
            message=message,
            code="PAYMENT_GATEWAY_TIMEOUT",
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        )


class PaymentGatewayUnavailableError(PaymentServiceError):
    def __init__(
        self,
        message: str = "Unable to reach payment gateway right now. Please try again shortly.",
    ):
        super().__init__(
            message=message,
            code="PAYMENT_GATEWAY_UNAVAILABLE",
            status_code=status.HTTP_502_BAD_GATEWAY,
        )


class PaymentProviderValidationError(PaymentServiceError):
    def __init__(
        self,
        message: str = "Payment provider rejected the request.",
        code: str = "PAYMENT_PROVIDER_REJECTED",
    ):
        super().__init__(
            message=message,
            code=code,
            status_code=status.HTTP_400_BAD_REQUEST,
        )


class RouteFeatureUnavailableError(PaymentServiceError):
    def __init__(
        self,
        message: str = (
            "Razorpay Route is not activated for this Razorpay account. "
            "Standard Checkout remains active, while Linked Account settlements require Route activation."
        ),
    ):
        super().__init__(
            message=message,
            code="RAZORPAY_ROUTE_UNAVAILABLE",
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        )


class PaymentPermissionError(PaymentServiceError):
    def __init__(
        self,
        message: str = "You do not have permission to perform this payment operation.",
    ):
        super().__init__(
            message=message,
            code="PERMISSION_DENIED",
            status_code=status.HTTP_403_FORBIDDEN,
        )


class PaymentNotFoundError(PaymentServiceError):
    def __init__(self, message: str = "Requested booking or payment record was not found."):
        super().__init__(
            message=message,
            code="NOT_FOUND",
            status_code=status.HTTP_404_NOT_FOUND,
        )


class PaymentStateConflictError(PaymentServiceError):
    def __init__(
        self,
        message: str,
        code: str = "PAYMENT_STATE_CONFLICT",
        meta: dict | None = None,
    ):
        super().__init__(
            message=message,
            code=code,
            status_code=status.HTTP_409_CONFLICT,
            meta=meta,
        )


class PaymentSignatureInvalidError(PaymentServiceError):
    def __init__(
        self,
        message: str = "Payment signature verification failed.",
    ):
        super().__init__(
            message=message,
            code="INVALID_PAYMENT_SIGNATURE",
            status_code=status.HTTP_400_BAD_REQUEST,
        )


class WebhookSignatureInvalidError(PaymentServiceError):
    def __init__(
        self,
        message: str = "Invalid Razorpay webhook signature.",
    ):
        super().__init__(
            message=message,
            code="INVALID_WEBHOOK_SIGNATURE",
            status_code=status.HTTP_400_BAD_REQUEST,
        )
