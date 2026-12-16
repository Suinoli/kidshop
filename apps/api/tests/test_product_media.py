"""Product image uploads and reusable size-chart library."""

import asyncio
import io

from fastapi import UploadFile
from starlette.datastructures import Headers

from app.models import Employee
from app.routers import media as media_api
from app.routers import products as products_api
from app.schemas import ProductCreate, ProductImageInput, VariantInput


def _admin() -> Employee:
    emp = Employee(
        shop_id="s1",
        name="Owner",
        email="owner@shop.test",
        role="store_admin",
        permissions=["products.manage", "settings.manage"],
    )
    emp.id = 1
    return emp


def _product(name: str, images: list[ProductImageInput]) -> ProductCreate:
    return ProductCreate(
        name=name,
        unit_price=499,
        variants=[VariantInput(size="4Y", sku=f"SKU-{name}", stock=2)],
        images=images,
    )


def test_upload_media_and_share_size_chart_across_products(db):
    admin = _admin()
    png = b"\x89PNG\r\n\x1a\n" + b"fake-image-bytes"
    upload = UploadFile(
        filename="size-chart.png",
        file=io.BytesIO(png),
        headers=Headers({"content-type": "image/png"}),
    )
    asset = asyncio.run(
        media_api.upload_media_asset(
            file=upload,
            alt="Kids size chart",
            shop_id="s1",
            db=db,
            employee=admin,
        )
    )
    assert asset.url == f"/api/v1/media/{asset.id}"
    assert asset.alt == "Kids size chart"

    # Uploading the same bytes again reuses the same library asset.
    again = asyncio.run(
        media_api.upload_media_asset(
            file=UploadFile(
                filename="copy.png",
                file=io.BytesIO(png),
                headers=Headers({"content-type": "image/png"}),
            ),
            alt="",
            shop_id="s1",
            db=db,
            employee=admin,
        )
    )
    assert again.id == asset.id

    chart = ProductImageInput(url=asset.url, alt="Kids size chart", kind="size_chart")
    p1 = products_api.create_product(
        _product(
            "Shared Chart Tee",
            [
                ProductImageInput(url="https://img.example/tee.jpg", kind="gallery"),
                chart,
            ],
        ),
        db=db,
        employee=admin,
    )
    p2 = products_api.create_product(
        _product("Shared Chart Shorts", [chart]),
        db=db,
        employee=admin,
    )

    assert [(image.kind, image.url) for image in p1.images] == [
        ("gallery", "https://img.example/tee.jpg"),
        ("size_chart", asset.url),
    ]
    assert [(image.kind, image.url) for image in p2.images] == [
        ("size_chart", asset.url),
    ]

    stored = media_api.get_media_asset(asset.id, db=db)
    assert stored.body == png
    assert stored.media_type == "image/png"


def test_update_product_replaces_images_and_keeps_kind(db):
    admin = _admin()
    product = products_api.create_product(
        _product(
            "Editable Images Tee",
            [ProductImageInput(url="https://img.example/a.jpg", kind="gallery")],
        ),
        db=db,
        employee=admin,
    )

    from app.schemas import ProductUpdate

    updated = products_api.update_product(
        product.id,
        ProductUpdate(
            images=[
                ProductImageInput(url="https://img.example/b.jpg", kind="gallery"),
                ProductImageInput(
                    url="https://img.example/chart.jpg", kind="size_chart"
                ),
            ]
        ),
        db=db,
        employee=admin,
    )
    assert [(image.kind, image.url) for image in updated.images] == [
        ("gallery", "https://img.example/b.jpg"),
        ("size_chart", "https://img.example/chart.jpg"),
    ]
    assert [image.position for image in updated.images] == [0, 1]
