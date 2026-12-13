from __future__ import annotations

import time
from dataclasses import dataclass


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
