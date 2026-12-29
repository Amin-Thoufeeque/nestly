import logging
import threading
from typing import Optional

import redis
from django.conf import settings

logger = logging.getLogger(__name__)

_client_lock = threading.Lock()
_redis_client: Optional[redis.Redis] = None
_redis_url: Optional[str] = None


def get_redis_client() -> redis.Redis:
    """
    Return a reusable singleton Redis client backed by a connection pool.
    Recreates the client only if REDIS_URL changes (e.g. in tests).
    """
    global _redis_client, _redis_url

    configured_url = getattr(settings, "REDIS_URL", "redis://127.0.0.1:6379/1")

    with _client_lock:
        if _redis_client is None or _redis_url != configured_url:
            if _redis_client is not None:
                try:
                    _redis_client.close()
                except Exception:
                    pass

            pool = redis.ConnectionPool.from_url(
                configured_url,
                decode_responses=True,
                socket_connect_timeout=2,
                socket_timeout=2,
                health_check_interval=30,
            )
            _redis_client = redis.Redis(connection_pool=pool)
            _redis_url = configured_url

        return _redis_client


def reset_redis_client() -> None:
    """Close and clear the cached Redis client (primarily for test isolation)."""
    global _redis_client, _redis_url

    with _client_lock:
        if _redis_client is not None:
            try:
                _redis_client.close()
            except Exception:
                pass
        _redis_client = None
        _redis_url = None
