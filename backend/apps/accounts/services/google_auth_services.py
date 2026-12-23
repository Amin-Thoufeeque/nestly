import json
import urllib.error
import urllib.parse
import urllib.request

from django.conf import settings
from google.auth import exceptions as google_exceptions
from google.auth import transport as google_transport
from google.oauth2 import id_token as google_id_token


GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token"
ALLOWED_ISSUERS = {"accounts.google.com", "https://accounts.google.com"}


class _UrllibResponse(google_transport.Response):
    """Minimal google.auth.transport.Response backed by urllib."""

    def __init__(self, status, headers, data):
        self._status = status
        self._headers = headers
        self._data = data

    @property
    def status(self):
        return self._status

    @property
    def headers(self):
        return self._headers

    @property
    def data(self):
        return self._data


class _UrllibRequest(google_transport.Request):
    """Minimal google.auth.transport.Request backed by urllib.request."""

    def __call__(
        self, url, method="GET", body=None, headers=None, timeout=10, **kwargs
    ):
        req = urllib.request.Request(
            url,
            data=body,
            headers=dict(headers or {}),
            method=method,
        )
        try:
            with urllib.request.urlopen(req, timeout=timeout or 10) as resp:
                return _UrllibResponse(
                    status=resp.status,
                    headers={k.lower(): v for k, v in resp.headers.items()},
                    data=resp.read(),
                )
        except urllib.error.HTTPError as exc:
            return _UrllibResponse(
                status=exc.code,
                headers={k.lower(): v for k, v in (exc.headers or {}).items()},
                data=exc.read(),
            )
        except urllib.error.URLError as exc:
            raise google_exceptions.TransportError(str(exc)) from exc


class GoogleAuthError(Exception):
    """Base error for Google OAuth verification failures."""

    def __init__(self, message, code="GOOGLE_AUTH_FAILED", status_code=400):
        super().__init__(message)
        self.message = message
        self.code = code
        self.status_code = status_code


def exchange_code_for_id_token(code: str, redirect_uri: str = "postmessage") -> str:
    """Exchange a Google OAuth authorization code for an ID token."""
    client_id = getattr(settings, "GOOGLE_OAUTH_CLIENT_ID", "")
    client_secret = getattr(settings, "GOOGLE_OAUTH_CLIENT_SECRET", "")

    if not client_id or not client_secret:
        raise GoogleAuthError(
            "Google OAuth is not configured on the server.",
            code="GOOGLE_OAUTH_NOT_CONFIGURED",
            status_code=503,
        )

    payload = urllib.parse.urlencode({
        "code": code,
        "client_id": client_id,
        "client_secret": client_secret,
        "redirect_uri": redirect_uri,
        "grant_type": "authorization_code",
    }).encode("utf-8")

    request = urllib.request.Request(
        GOOGLE_TOKEN_URL,
        data=payload,
        headers={"Content-Type": "application/x-www-form-urlencoded"},
        method="POST",
    )

    try:
        with urllib.request.urlopen(request, timeout=10) as response:
            body = json.loads(response.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        error_body = exc.read().decode("utf-8", errors="replace")
        try:
            parsed = json.loads(error_body)
            detail = parsed.get("error_description") or parsed.get("error") or error_body
        except json.JSONDecodeError:
            detail = error_body
        raise GoogleAuthError(
            f"Google token exchange failed: {detail}",
            code="GOOGLE_TOKEN_EXCHANGE_FAILED",
            status_code=400,
        ) from exc
    except urllib.error.URLError as exc:
        raise GoogleAuthError(
            "Unable to reach Google authentication servers.",
            code="GOOGLE_SERVICE_UNAVAILABLE",
            status_code=502,
        ) from exc

    raw_id_token = body.get("id_token")
    if not raw_id_token:
        raise GoogleAuthError(
            "Google did not return an ID token.",
            code="GOOGLE_ID_TOKEN_MISSING",
            status_code=400,
        )

    return raw_id_token


def verify_google_id_token(raw_id_token: str) -> dict:
    """Verify a Google ID token and return normalized user claims."""
    client_id = getattr(settings, "GOOGLE_OAUTH_CLIENT_ID", "")
    if not client_id:
        raise GoogleAuthError(
            "Google OAuth is not configured on the server.",
            code="GOOGLE_OAUTH_NOT_CONFIGURED",
            status_code=503,
        )

    try:
        id_info = google_id_token.verify_oauth2_token(
            raw_id_token,
            _UrllibRequest(),
            client_id,
        )
    except ValueError as exc:
        raise GoogleAuthError(
            "Invalid or expired Google token.",
            code="INVALID_GOOGLE_TOKEN",
            status_code=400,
        ) from exc
    except Exception as exc:
        raise GoogleAuthError(
            "Unable to verify Google token.",
            code="GOOGLE_VERIFICATION_FAILED",
            status_code=502,
        ) from exc

    if id_info.get("iss") not in ALLOWED_ISSUERS:
        raise GoogleAuthError(
            "Invalid Google token issuer.",
            code="INVALID_GOOGLE_ISSUER",
            status_code=400,
        )

    email = (id_info.get("email") or "").strip().lower()
    if not email or not id_info.get("email_verified"):
        raise GoogleAuthError(
            "Your Google account email is missing or not verified.",
            code="GOOGLE_EMAIL_NOT_VERIFIED",
            status_code=400,
        )

    return {
        "email": email,
        "name": (id_info.get("name") or email.split("@")[0]).strip()[:150],
        "picture": id_info.get("picture"),
        "sub": id_info.get("sub"),
    }


def authenticate_google_user(*, code: str = "", id_token: str = "") -> dict:
    """Verify Google credentials from either an auth code or an ID token."""
    raw_token = id_token or exchange_code_for_id_token(code)
    return verify_google_id_token(raw_token)
