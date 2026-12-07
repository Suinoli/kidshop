ROLE_PERMISSIONS: dict[str, list[str]] = {
    "store_admin": [
        "pos.billing",
        "orders.manage",
        "inventory.manage",
        "products.manage",
        "reports.view",
        "staff.manage",
        "settings.manage",
    ],
    "manager": [
        "pos.billing",
        "orders.manage",
        "inventory.manage",
        "products.manage",
        "reports.view",
    ],
    "cashier": ["pos.billing"],
    "inventory": ["inventory.manage", "products.manage"],
}
