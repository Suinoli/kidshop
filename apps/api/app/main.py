import asyncio
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.db import SessionLocal, engine
from app.routers import (
    assisted_orders,
    auth,
    campaigns,
    catalog,
    catalog_meta,
    channels,
    customers,
    google_reviews,
    imports,
    inventory,
    lead_wallet,
    leads,
    marketing,
    media,
    ops,
    platform_leads,
    pos_returns,
    pos_sales,
    pos_settings,
    products,
    purchases,
    promotions,
    rebuy,
    segments,
    sellers,
    shops,
    staff,
    storefront,
    tag_discounts,
)
from app.schema_sync import ensure_schema
from app.seed import seed_database
from app.services.marketing_dispatch import run_due_tasks

log = logging.getLogger(__name__)


async def _scheduler_loop() -> None:
    """Dispatch scheduled campaigns and repeat-purchase reminders."""
    while True:
        try:
            with SessionLocal() as db:
                run_due_tasks(db)
        except Exception:  # pragma: no cover - defensive scheduler guard
            log.exception("marketing scheduler tick failed")
        await asyncio.sleep(30)


@asynccontextmanager
async def lifespan(app: FastAPI):
    if settings.auto_create_tables:
        # create_all + add any columns that were added to the models later.
        ensure_schema(engine)
    if settings.seed_demo:
        with SessionLocal() as db:
            seed_database(db)
    task = (
        asyncio.create_task(_scheduler_loop()) if settings.scheduler_enabled else None
    )
    try:
        yield
    finally:
        if task is not None:
            task.cancel()


app = FastAPI(
    title="ShopKid API",
    version="0.1.0",
    description="Marketplace + POS backend (products, per-shop CRM, staff, assisted orders).",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_origin_regex=settings.cors_origin_regex or None,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

api_prefix = "/api/v1"
app.include_router(shops.router, prefix=api_prefix)
app.include_router(products.router, prefix=api_prefix)
app.include_router(media.router, prefix=api_prefix)
app.include_router(customers.router, prefix=api_prefix)
app.include_router(leads.router, prefix=api_prefix)
app.include_router(segments.router, prefix=api_prefix)
app.include_router(campaigns.router, prefix=api_prefix)
app.include_router(auth.router, prefix=api_prefix)
app.include_router(staff.router, prefix=api_prefix)
app.include_router(imports.router, prefix=api_prefix)
app.include_router(assisted_orders.router, prefix=api_prefix)
app.include_router(pos_sales.router, prefix=api_prefix)
app.include_router(pos_returns.router, prefix=api_prefix)
app.include_router(pos_settings.router, prefix=api_prefix)
app.include_router(purchases.router, prefix=api_prefix)
app.include_router(storefront.router, prefix=api_prefix)
app.include_router(promotions.router, prefix=api_prefix)
app.include_router(catalog_meta.categories_router, prefix=api_prefix)
app.include_router(catalog_meta.tags_router, prefix=api_prefix)
app.include_router(tag_discounts.router, prefix=api_prefix)
app.include_router(marketing.router, prefix=api_prefix)
app.include_router(google_reviews.router, prefix=api_prefix)
app.include_router(rebuy.router, prefix=api_prefix)
app.include_router(platform_leads.router, prefix=api_prefix)
app.include_router(lead_wallet.router, prefix=api_prefix)
app.include_router(ops.router, prefix=api_prefix)
app.include_router(sellers.router, prefix=api_prefix)
app.include_router(catalog.router, prefix=api_prefix)
app.include_router(inventory.router, prefix=api_prefix)
app.include_router(channels.router, prefix=api_prefix)


@app.get("/health")
def health():
    return {"status": "ok"}
