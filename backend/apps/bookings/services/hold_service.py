import logging
from datetime import date, timedelta
from typing import List

import redis

from apps.core.redis_client import get_redis_client
from .exceptions import DatesAlreadyHeldError, RedisHoldUnavailableError

logger = logging.getLogger(__name__)

HOLD_TTL_SECONDS = 900  # 15 minutes
HOLD_KEY_PREFIX = "nestly:hold"

ACQUIRE_HOLD_LUA = """
local hold_token = ARGV[1]
local ttl = tonumber(ARGV[2])

for i = 1, #KEYS do
    local current = redis.call("GET", KEYS[i])
    if current and current ~= hold_token then
        return 0
    end
end

for i = 1, #KEYS do
    redis.call("SET", KEYS[i], hold_token, "EX", ttl)
end

return 1
"""

RELEASE_HOLD_LUA = """
local hold_token = ARGV[1]
local released = 0

for i = 1, #KEYS do
    local current = redis.call("GET", KEYS[i])
    if current == hold_token then
        redis.call("DEL", KEYS[i])
        released = released + 1
    end
end

return released
"""


def build_hold_keys(
    property_id: int,
    check_in_date: date,
    check_out_date: date,
) -> List[str]:
    """
    Generate one Redis key per property-night in [check_in_date, check_out_date).
    The checkout date is excluded so back-to-back bookings are allowed.
    """
    if check_out_date <= check_in_date:
        raise ValueError("check_out_date must be after check_in_date.")

    keys: List[str] = []
    current_date = check_in_date
    while current_date < check_out_date:
        keys.append(
            f"{HOLD_KEY_PREFIX}:property_{property_id}:{current_date.isoformat()}"
        )
        current_date += timedelta(days=1)
    return keys


def acquire_hold_locks(
    property_id: int,
    check_in_date: date,
    check_out_date: date,
    hold_token: str,
    ttl_seconds: int = HOLD_TTL_SECONDS,
) -> List[str]:
    """
    Atomically acquire Redis night locks for a booking hold.
    Raises DatesAlreadyHeldError if any night is held by another booking.
    Raises RedisHoldUnavailableError if Redis is unavailable.
    """
    keys = build_hold_keys(property_id, check_in_date, check_out_date)
    token_str = str(hold_token)

    try:
        client = get_redis_client()
        result = client.eval(ACQUIRE_HOLD_LUA, len(keys), *keys, token_str, int(ttl_seconds))
    except redis.RedisError as exc:
        logger.error(
            "Redis error while acquiring hold locks for property_id=%s: %s",
            property_id,
            exc,
        )
        raise RedisHoldUnavailableError() from exc

    if int(result) != 1:
        raise DatesAlreadyHeldError()

    return keys


def release_hold_locks(
    property_id: int,
    check_in_date: date,
    check_out_date: date,
    hold_token: str,
) -> int:
    """
    Safely release Redis night locks only if their value matches hold_token.
    Idempotent and safe against Redis failures.
    """
    keys = build_hold_keys(property_id, check_in_date, check_out_date)
    token_str = str(hold_token)

    try:
        client = get_redis_client()
        released = client.eval(RELEASE_HOLD_LUA, len(keys), *keys, token_str)
        return int(released)
    except redis.RedisError as exc:
        logger.warning(
            "Redis error while releasing hold locks for property_id=%s: %s",
            property_id,
            exc,
        )
        return 0
