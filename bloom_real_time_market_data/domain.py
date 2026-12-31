from pydantic import Field

from .runtime import IST, BaseRecord


class Record(BaseRecord):
    price: float = Field(gt=0, le=1e12)
    previous_close: float = Field(gt=0, le=1e12)
    volume: int = Field(ge=0, le=10**15)


def analyze(rows):
    """Each print/bar carries incremental volume. Group by Indian session date."""
    result = {}
    for r in rows:
        day = r.at.astimezone(IST).date().isoformat()
        if r.entity not in result:
            result[r.entity] = dict(
                day=day,
                last=r.price,
                previous=r.previous_close,
                change=round(100 * (r.price / r.previous_close - 1), 3),
                high=r.price,
                low=r.price,
                volume=0,
                at=r.at.isoformat(),
            )
        info = result[r.entity]
        if info["day"] == day:
            info["open"] = r.price
            info["high"] = max(info["high"], r.price)
            info["low"] = min(info["low"], r.price)
            info["volume"] += r.volume
    return result
