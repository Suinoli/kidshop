"""Auto-applied tag-based quantity discounts (BOGO / tiered).

A ``TagDiscount`` is attached to a product tag. Any line whose product carries
that tag participates in the offer automatically — no promo code is needed.

Two rule types are supported:

* ``bogo`` — buy one get one free. For ``N`` tagged units, ``N // 2`` of the
  cheapest units are free.
* ``tiered`` — quantity tiers, e.g. ``[{min_qty: 1, percent: 10},
  {min_qty: 2, percent: 30}]``. The best tier the *total* tagged quantity
  qualifies for is applied to all eligible units.

The helpers here are intentionally pure so the POS, storefront checkout and
tests share one implementation.
"""

from __future__ import annotations

from decimal import Decimal
from typing import Iterable

MONEY = Decimal("0.01")


def _money(value: object) -> Decimal:
    return Decimal(str(value)).quantize(MONEY)


def normalize_tiers(raw: object) -> list[dict]:
    """Coerce stored/input tiers to ``[{min_qty: int, percent: float}]``."""
    if not isinstance(raw, (list, tuple)):
        return []
    tiers: list[dict] = []
    for item in raw:
        if not isinstance(item, dict):
            continue
        try:
            min_qty = int(item.get("min_qty", item.get("minQty", 0)))
            percent = float(item.get("percent", 0))
        except (TypeError, ValueError):
            continue
        if min_qty < 1:
            continue
        percent = max(0.0, min(percent, 100.0))
        if percent <= 0:
            continue
        tiers.append({"min_qty": min_qty, "percent": percent})
    tiers.sort(key=lambda tier: tier["min_qty"])
    return tiers


def _line_tags(line: dict) -> set[str]:
    tags = line.get("tags") or []
    return {str(tag).strip().lower() for tag in tags if str(tag).strip()}


def compute_tag_discounts(
    lines: Iterable[dict], rules: Iterable[object]
) -> tuple[Decimal, list[dict]]:
    """Return ``(total_discount, applied_offers)`` for the supplied lines.

    Each line needs ``qty``, ``unit_price`` and ``tags`` keys.
    """
    line_list = list(lines)
    total_discount = Decimal("0")
    applied: list[dict] = []

    for rule in rules:
        if getattr(rule, "status", "active") != "active":
            continue
        tag = getattr(rule, "tag", None)
        tag_name = getattr(tag, "name", None)
        if not tag_name:
            continue
        needle = tag_name.strip().lower()

        eligible = [line for line in line_list if needle in _line_tags(line)]
        if not eligible:
            continue
        total_qty = sum(max(int(line.get("qty", 0)), 0) for line in eligible)
        if total_qty <= 0:
            continue

        rule_type = getattr(rule, "rule_type", "tiered")
        discount = Decimal("0")
        entry: dict = {
            "tag_id": getattr(rule, "tag_id", None),
            "tag_name": tag_name,
            "rule_type": rule_type,
            "qty": total_qty,
        }

        if rule_type == "bogo":
            free_qty = total_qty // 2
            if free_qty <= 0:
                continue
            unit_prices: list[Decimal] = []
            for line in eligible:
                price = _money(line.get("unit_price", 0))
                unit_prices.extend([price] * max(int(line.get("qty", 0)), 0))
            unit_prices.sort()
            discount = sum(unit_prices[:free_qty], Decimal("0")).quantize(MONEY)
            entry["free_qty"] = free_qty
        else:
            tiers = normalize_tiers(getattr(rule, "tiers", None))
            applicable = [t for t in tiers if t["min_qty"] <= total_qty]
            if not applicable:
                continue
            best = max(applicable, key=lambda t: (t["min_qty"], t["percent"]))
            percent = Decimal(str(best["percent"]))
            gross = sum(
                (
                    _money(line.get("unit_price", 0)) * int(line.get("qty", 0))
                    for line in eligible
                ),
                Decimal("0"),
            )
            discount = (gross * percent / Decimal("100")).quantize(MONEY)
            entry["percent"] = float(percent)
            entry["min_qty"] = best["min_qty"]

        if discount <= 0:
            continue
        entry["discount"] = float(discount)
        applied.append(entry)
        total_discount += discount

    return total_discount.quantize(MONEY), applied
