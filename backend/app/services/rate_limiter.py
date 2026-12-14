from __future__ import annotations

import time
from collections import OrderedDict
from dataclasses import dataclass

from fastapi import HTTPException, Request


@dataclass
class TokenBucket:
    rate_per_sec: float
    capacity: float
    tokens: float
    last_refill: float

    def consume(self, amount: float = 1.0) -> bool:
        now = time.monotonic()
        elapsed = max(0.0, now - self.last_refill)
        self.tokens = min(self.capacity, self.tokens + elapsed * self.rate_per_sec)
        self.last_refill = now
        if self.tokens >= amount:
            self.tokens -= amount
            return True
        return False


class SocketRateLimiter:
    """Per-connection token-bucket rate limiter protecting WS rooms from floods."""

    def __init__(self) -> None:
        now = time.monotonic()
        self.general = TokenBucket(rate_per_sec=25.0, capacity=45.0, tokens=45.0, last_refill=now)
        self.reactions = TokenBucket(rate_per_sec=3.0, capacity=6.0, tokens=6.0, last_refill=now)

    def allow_message(self) -> bool:
        return self.general.consume(1.0)

    def allow_reaction(self) -> bool:
        return self.reactions.consume(1.0)


class IPRateLimiter:
    """Bounded LRU per-IP token bucket protecting public REST endpoints from abuse."""

    def __init__(self, max_entries: int = 4096) -> None:
        self._max_entries = max_entries
        self._buckets: OrderedDict[tuple[str, str], TokenBucket] = OrderedDict()

    def allow(self, client_ip: str, scope: str, rate_per_min: float, burst: float) -> bool:
        key = (scope, client_ip)
        bucket = self._buckets.get(key)
        if bucket is None:
            now = time.monotonic()
            bucket = TokenBucket(
                rate_per_sec=rate_per_min / 60.0,
                capacity=burst,
                tokens=burst,
                last_refill=now,
            )
            self._buckets[key] = bucket
            if len(self._buckets) > self._max_entries:
                self._buckets.popitem(last=False)
        else:
            self._buckets.move_to_end(key)
        return bucket.consume(1.0)


def extract_client_ip(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        first = forwarded.split(",")[0].strip()
        if first:
            return first[:64]
    if request.client and request.client.host:
        return request.client.host[:64]
    return "unknown"


def enforce_ip_rate_limit(
    request: Request,
    scope: str,
    rate_per_min: float,
    burst: float,
) -> None:
    settings = request.app.state.settings
    if not settings.enable_rate_limiting:
        return
    limiter: IPRateLimiter = request.app.state.ip_rate_limiter
    ip = extract_client_ip(request)
    if not limiter.allow(ip, scope, rate_per_min=rate_per_min, burst=burst):
        raise HTTPException(
            status_code=429,
            detail={
                "code": "RATE_LIMITED",
                "message_en": "Too many requests. Please wait a moment and try again.",
                "message_bn": "অনেক বেশি অনুরোধ পাঠানো হয়েছে। একটু অপেক্ষা করে আবার চেষ্টা করুন।",
            },
        )
