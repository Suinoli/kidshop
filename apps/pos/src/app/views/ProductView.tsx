import { useDeferredValue, useEffect, useRef, useState } from "react";
import {
  useBulkDeleteManagedProducts,
  useBulkTagProducts,
  useCategories,
  useCreateCategory,
  useDeleteManagedProduct,
  useDeleteTagDiscount,
  useImportProducts,
  useManagedProducts,
  useMediaLibrary,
  usePatchManagedProduct,
  useSaveTagDiscount,
  useTagDiscounts,
  useTags,
  useUpdateManagedProduct,
  useUploadMedia,
  resolveMediaUrl,
} from "@shopkid/api";
import type { UpdateManagedProductInput } from "@shopkid/api";
import type { ManagedProduct, MediaAsset, TagDiscount } from "@shopkid/schemas";
import { formatINR } from "@shopkid/state";

type DraftVariant = {
  id?: number;
  size: string;
  sku: string;
  barcode: string;
  stock: number;
  unitPrice: number;
  mrp: number;
  purchasePrice: number | null;
  taxPercent: number | null;
};

type DraftImage = {
  url: string;
  alt: string;
  kind: "gallery" | "size_chart";
};

type ProductDraft = {
  name: string;
  category: string;
  description: string;
  unitPrice: number;
  mrp: number;
  priceWithTax: number;
  taxPercent: number;
  purchasePrice: number;
  isOnline: boolean;
  isNotForSale: boolean;
  brand: string;
  color: string;
  ageRange: string;
  sizeSystem: string;
  fit: string;
  material: string;
  care: string;
  occasion: string;
  season: string;
  gender: string;
  safetyInfo: string;
  status: string;
  tags: string[];
  images: DraftImage[];
  variants: DraftVariant[];
};

const SAMPLE_HEADERS = [
  "Product",
  "Variant",
  "Category",
  "Barcode",
  "Unit Price",
  "MRP",
  "Price with Tax",
  "Tax",
  "Qty",
  "Show Online",
  "Purchase Unit Price",
  "Description",
  "Sku Id",
  "Product Code",
  "Not For Sale",
];

const SAMPLE_ROW = [
  "Kids Cotton T-Shirt",
  "4 year",
  "Tops",
  "8901234567890",
  "499",
  "499",
  "524",
  "5",
  "12",
  "0",
  "300",
  "Soft cotton tee",
  "SKU-TSHIRT-4Y",
  "P-1001",
  "0",
];

function downloadSample() {
  const csv = [SAMPLE_HEADERS, SAMPLE_ROW]
    .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(","))
    .join("\n");
  const blob = new Blob([`\ufeff${csv}`], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "products-sample.csv";
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function InlineMrpCell({
  product,
  shopId,
  onError,
}: {
  product: ManagedProduct;
  shopId: string;
  onError: (message: string) => void;
}) {
  const [value, setValue] = useState(String(product.mrp ?? 0));
  const patchProduct = usePatchManagedProduct();

  useEffect(() => {
    setValue(String(product.mrp ?? 0));
  }, [product.mrp]);

  const commit = () => {
    const parsed = Number(value);
    if (Number.isNaN(parsed) || parsed < 0) {
      onError("MRP must be a positive amount");
      setValue(String(product.mrp ?? 0));
      return;
    }
    if (parsed === Number(product.mrp ?? 0)) return;
    patchProduct.mutate(
      { productId: product.id, shopId, patch: { mrp: parsed } },
      { onError: (error) => onError(error.message) },
    );
  };

  return (
    <span className="inline-tax">
      <input
        type="number"
        min={0}
        value={value}
        disabled={patchProduct.isPending}
        onChange={(e) => setValue(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") commit();
          if (e.key === "Escape") setValue(String(product.mrp ?? 0));
        }}
        title="Edit MRP inline (used as the POS selling price)"
      />
      {patchProduct.isPending && <span className="muted tiny">…</span>}
    </span>
  );
}

function InlineTaxCell({
  product,
  shopId,
  onError,
}: {
  product: ManagedProduct;
  shopId: string;
  onError: (message: string) => void;
}) {
  const [value, setValue] = useState(String(product.taxPercent ?? 0));
  const patchProduct = usePatchManagedProduct();

  useEffect(() => {
    setValue(String(product.taxPercent ?? 0));
  }, [product.taxPercent]);

  const commit = () => {
    const parsed = Number(value);
    if (Number.isNaN(parsed) || parsed < 0 || parsed > 100) {
      onError("Tax % must be between 0 and 100");
      setValue(String(product.taxPercent ?? 0));
      return;
    }
    if (parsed === Number(product.taxPercent ?? 0)) return;
    patchProduct.mutate(
      { productId: product.id, shopId, patch: { taxPercent: parsed } },
      { onError: (error) => onError(error.message) },
    );
  };

  return (
    <span className="inline-tax">
      <input
        type="number"
        min={0}
        max={100}
        step="0.1"
        value={value}
        disabled={patchProduct.isPending}
        onChange={(e) => setValue(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") commit();
          if (e.key === "Escape") setValue(String(product.taxPercent ?? 0));
        }}
        title="Edit tax % inline"
      />
      <span>%</span>
      {patchProduct.isPending && <span className="muted tiny">…</span>}
    </span>
  );
}

function offerSummary(rule: TagDiscount): string {
  if (rule.ruleType === "bogo") return "Buy 1 get 1 free";
  const tiers = [...(rule.tiers ?? [])].sort((a, b) => a.minQty - b.minQty);
  if (!tiers.length) return "No tiers";
  return tiers
    .map((tier) => `Buy ${tier.minQty} → ${tier.percent}% off`)
    .join(" · ");
}

type OfferDraft = {
  id?: number;
  tagId?: number;
  tagName: string;
  ruleType: "bogo" | "tiered";
  tiers: { minQty: number; percent: number }[];
  status: "active" | "inactive";
};

function blankOffer(): OfferDraft {
  return {
    tagName: "",
    ruleType: "tiered",
    tiers: [
      { minQty: 1, percent: 10 },
      { minQty: 2, percent: 30 },
    ],
    status: "active",
  };
}

function emptyDraft(product: ManagedProduct): ProductDraft {
  return {
    name: product.name,
    category: product.category,
    description: product.description,
    unitPrice: product.unitPrice,
    mrp: product.mrp,
    priceWithTax: product.priceWithTax,
    taxPercent: product.taxPercent,
    purchasePrice: product.purchasePrice,
    isOnline: product.isOnline,
    isNotForSale: product.isNotForSale,
    brand: product.brand,
    color: product.color,
    ageRange: product.ageRange,
    sizeSystem: product.sizeSystem,
    fit: product.fit,
    material: product.material,
    care: product.care,
    occasion: product.occasion,
    season: product.season,
    gender: product.gender,
    safetyInfo: product.safetyInfo,
    status: product.status,
    tags: product.tags,
    images: product.images.map((image) => ({
      url: image.url,
      alt: image.alt,
      kind: image.kind,
    })),
    variants: product.variants.map((variant) => ({
      id: variant.id,
      size: variant.size,
      sku: variant.sku ?? "",
      barcode: variant.barcode ?? "",
      stock: variant.stock,
      unitPrice: variant.unitPrice,
      mrp: variant.mrp,
      purchasePrice: variant.purchasePrice ?? null,
      taxPercent: variant.taxPercent ?? null,
    })),
  };
}

function ProductImagePicker({
  kind,
  title,
  hint,
  items,
  library,
  uploading,
  onUpload,
  onAdd,
  onRemove,
  onAltChange,
}: {
  kind: "gallery" | "size_chart";
  title: string;
  hint: string;
  items: { image: DraftImage; index: number }[];
  library: MediaAsset[];
  uploading: boolean;
  onUpload: (kind: "gallery" | "size_chart", files: FileList | File[]) => void;
  onAdd: (image: DraftImage) => void;
  onRemove: (index: number) => void;
  onAltChange: (index: number, alt: string) => void;
}) {
  const [urlInput, setUrlInput] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const availableLibrary = library.filter(
    (asset) => !items.some((item) => item.image.url === asset.url),
  );

  const addUrl = () => {
    const url = urlInput.trim();
    if (!url) return;
    onAdd({ url, alt: "", kind });
    setUrlInput("");
  };

  return (
    <section className={`product-images-editor ${kind === "size_chart" ? "size-chart" : ""}`}>
      <div className="panel-head">
        <div>
          <h3>{title}</h3>
          <p className="muted tiny">{hint}</p>
        </div>
        <button
          className="btn tiny"
          type="button"
          disabled={uploading}
          onClick={() => fileRef.current?.click()}
        >
          {uploading ? "Uploading…" : "+ Upload"}
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          multiple
          hidden
          onChange={(e) => {
            onUpload(kind, e.target.files ?? []);
            e.target.value = "";
          }}
        />
      </div>

      {items.length > 0 ? (
        <div className="product-image-grid">
          {items.map(({ image, index }) => (
            <div className="product-image-card" key={`${kind}-${index}-${image.url}`}>
              <img
                src={resolveMediaUrl(image.url) ?? image.url}
                alt={image.alt || title}
              />
              <input
                placeholder="Alt text"
                value={image.alt}
                onChange={(e) => onAltChange(index, e.target.value)}
              />
              <button
                className="link danger"
                type="button"
                onClick={() => onRemove(index)}
              >
                Remove
              </button>
            </div>
          ))}
        </div>
      ) : (
        <p className="muted tiny pad">
          {kind === "size_chart" ? "No size chart image yet." : "No product images yet."}
        </p>
      )}

      <div className="inline-fields">
        <input
          placeholder={
            kind === "size_chart"
              ? "Or paste size chart image URL…"
              : "Or paste product image URL…"
          }
          value={urlInput}
          onChange={(e) => setUrlInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              addUrl();
            }
          }}
        />
        <button
          className="btn tiny"
          type="button"
          disabled={!urlInput.trim()}
          onClick={addUrl}
        >
          Add URL
        </button>
      </div>

      {availableLibrary.length > 0 && (
        <label className="library-picker">
          <span>Use from image library</span>
          <select
            value=""
            onChange={(e) => {
              const asset = availableLibrary.find(
                (item) => String(item.id) === e.target.value,
              );
              if (asset) {
                onAdd({
                  url: asset.url,
                  alt: asset.alt || asset.filename,
                  kind,
                });
              }
              e.target.value = "";
            }}
          >
            <option value="">Choose an uploaded image…</option>
            {availableLibrary.map((asset) => (
              <option key={asset.id} value={asset.id}>
                {asset.alt || asset.filename || `Image #${asset.id}`}
              </option>
            ))}
          </select>
        </label>
      )}
    </section>
  );
}

export function ProductView({ shopId }: { shopId: string }) {
  const PAGE_SIZE = 20;
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);
  const [page, setPage] = useState(1);
  useEffect(() => {
    setPage(1);
  }, [deferredSearch]);

  const { data, isLoading } = useManagedProducts(
    shopId,
    deferredSearch,
    page,
    PAGE_SIZE,
  );
  const products = data?.items ?? [];
  const total = data?.total ?? 0;

  const updateProduct = useUpdateManagedProduct();
  const { data: mediaLibrary } = useMediaLibrary(shopId);
  const uploadMedia = useUploadMedia();
  const [uploadingKind, setUploadingKind] = useState<"gallery" | "size_chart" | null>(
    null,
  );
  const importProducts = useImportProducts();
  const { data: categories } = useCategories(shopId);
  const { data: tagOptions } = useTags(shopId);
  const createCategory = useCreateCategory();
  const [newCategory, setNewCategory] = useState("");
  const [newTag, setNewTag] = useState("");

  const bulkTag = useBulkTagProducts();
  const deleteProduct = useDeleteManagedProduct();
  const bulkDeleteProducts = useBulkDeleteManagedProducts();
  const { data: tagDiscounts } = useTagDiscounts(shopId);
  const saveTagDiscount = useSaveTagDiscount();
  const deleteTagDiscount = useDeleteTagDiscount();
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [bulkTagName, setBulkTagName] = useState("");
  const [bulkMessage, setBulkMessage] = useState("");
  const [offerDraft, setOfferDraft] = useState<OfferDraft | null>(null);
  const [offerError, setOfferError] = useState("");

  useEffect(() => {
    setSelectedIds([]);
  }, [deferredSearch, page]);

  const [editing, setEditing] = useState<ManagedProduct | null>(null);
  const [draft, setDraft] = useState<ProductDraft | null>(null);
  const [saveError, setSaveError] = useState("");

  const [showUpload, setShowUpload] = useState(false);
  const [dryRun, setDryRun] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const openEditor = (product: ManagedProduct) => {
    setEditing(product);
    setDraft(emptyDraft(product));
    setSaveError("");
  };

  const patchDraft = (patch: Partial<ProductDraft>) =>
    setDraft((current) => (current ? { ...current, ...patch } : current));

  const patchVariant = (index: number, patch: Partial<DraftVariant>) =>
    setDraft((current) =>
      current
        ? {
            ...current,
            variants: current.variants.map((variant, i) =>
              i === index ? { ...variant, ...patch } : variant,
            ),
          }
        : current,
    );

  const addVariant = () =>
    setDraft((current) =>
      current
        ? {
            ...current,
            variants: [
              ...current.variants,
              {
                size: "One Size",
                sku: "",
                barcode: "",
                stock: 0,
                unitPrice: current.unitPrice,
                mrp: current.mrp,
                purchasePrice: null,
                taxPercent: null,
              },
            ],
          }
        : current,
    );

  const removeVariant = (index: number) =>
    setDraft((current) =>
      current
        ? {
            ...current,
            variants: current.variants.filter((_, i) => i !== index),
          }
        : current,
    );

  const addImage = (image: DraftImage) =>
    setDraft((current) =>
      current ? { ...current, images: [...current.images, image] } : current,
    );

  const removeImage = (index: number) =>
    setDraft((current) =>
      current
        ? { ...current, images: current.images.filter((_, i) => i !== index) }
        : current,
    );

  const updateImageAlt = (index: number, alt: string) =>
    setDraft((current) =>
      current
        ? {
            ...current,
            images: current.images.map((image, i) =>
              i === index ? { ...image, alt } : image,
            ),
          }
        : current,
    );

  const handleImageUpload = async (
    kind: "gallery" | "size_chart",
    files: FileList | File[] | null,
  ) => {
    const list = Array.from(files ?? []);
    if (!list.length) return;
    setSaveError("");
    setUploadingKind(kind);
    try {
      const assets = await Promise.all(
        list.map((file) =>
          uploadMedia.mutateAsync({
            shopId,
            file,
            alt: file.name.replace(/\.[^.]+$/, ""),
          }),
        ),
      );
      setDraft((current) =>
        current
          ? {
              ...current,
              isOnline: kind === "gallery" ? true : current.isOnline,
              images: [
                ...current.images,
                ...assets.map((asset) => ({
                  url: asset.url,
                  alt: asset.alt || asset.filename,
                  kind,
                })),
              ],
            }
          : current,
      );
    } catch (error) {
      setSaveError((error as Error).message);
    } finally {
      setUploadingKind(null);
    }
  };

  const toggleSelect = (id: number) =>
    setSelectedIds((current) =>
      current.includes(id)
        ? current.filter((value) => value !== id)
        : [...current, id],
    );

  const allOnPageSelected =
    products.length > 0 && products.every((product) => selectedIds.includes(product.id));

  const togglePage = () =>
    setSelectedIds(allOnPageSelected ? [] : products.map((product) => product.id));

  const applyBulkTag = (applyToAll: boolean) => {
    const tag = bulkTagName.trim();
    setBulkMessage("");
    if (!tag) {
      setBulkMessage("Enter or pick a tag name first");
      return;
    }
    if (!applyToAll && !selectedIds.length) {
      setBulkMessage("Select at least one product first");
      return;
    }
    if (
      applyToAll &&
      !window.confirm(`Add tag “${tag}” to all ${total} matching products?`)
    ) {
      return;
    }
    bulkTag.mutate(
      {
        shopId,
        tag,
        productIds: applyToAll ? [] : selectedIds,
        applyToAll,
        q: applyToAll ? deferredSearch : "",
      },
      {
        onSuccess: (result) => {
          setBulkMessage(
            `Tag “${result.tag}” applied to ${result.updated} of ${result.total} product(s)`,
          );
          setSelectedIds([]);
          setBulkTagName("");
        },
        onError: (error) => setBulkMessage(error.message),
      },
    );
  };

  const handleDeleteProduct = (product: ManagedProduct) => {
    setBulkMessage("");
    if (
      !window.confirm(
        `Delete “${product.name}”? It will be removed from products and billing. Past sales are kept.`,
      )
    ) {
      return;
    }
    deleteProduct.mutate(
      { productId: product.id, shopId },
      {
        onSuccess: () =>
          setSelectedIds((current) =>
            current.filter((id) => id !== product.id),
          ),
        onError: (error) => setBulkMessage(error.message),
      },
    );
  };

  const handleBulkDelete = () => {
    setBulkMessage("");
    if (!selectedIds.length) {
      setBulkMessage("Select at least one product first");
      return;
    }
    if (
      !window.confirm(
        `Delete ${selectedIds.length} selected product(s)? They will be removed from products and billing. Past sales are kept.`,
      )
    ) {
      return;
    }
    bulkDeleteProducts.mutate(
      { productIds: selectedIds, shopId },
      {
        onSuccess: (result) => {
          setBulkMessage(`Deleted ${result.deleted} product(s)`);
          setSelectedIds([]);
        },
        onError: (error) => setBulkMessage(error.message),
      },
    );
  };

  const openOffer = (rule: TagDiscount) => {
    setOfferError("");
    setOfferDraft({
      id: rule.id,
      tagId: rule.tagId,
      tagName: rule.tagName,
      ruleType: rule.ruleType,
      tiers: rule.tiers.length ? rule.tiers : [{ minQty: 1, percent: 10 }],
      status: rule.status,
    });
  };

  const patchOffer = (patch: Partial<OfferDraft>) =>
    setOfferDraft((current) => (current ? { ...current, ...patch } : current));

  const patchTier = (index: number, patch: Partial<{ minQty: number; percent: number }>) =>
    setOfferDraft((current) =>
      current
        ? {
            ...current,
            tiers: current.tiers.map((tier, i) =>
              i === index ? { ...tier, ...patch } : tier,
            ),
          }
        : current,
    );

  const saveOffer = () => {
    if (!offerDraft) return;
    setOfferError("");
    const tagName = offerDraft.tagName.trim();
    if (!offerDraft.tagId && !tagName) {
      setOfferError("Pick a tag or type a new tag name");
      return;
    }
    const tiers = offerDraft.tiers
      .map((tier) => ({
        minQty: Math.max(1, Math.round(Number(tier.minQty) || 0)),
        percent: Math.min(100, Math.max(0, Number(tier.percent) || 0)),
      }))
      .filter((tier) => tier.percent > 0);
    if (offerDraft.ruleType === "tiered" && !tiers.length) {
      setOfferError("Add at least one tier (minimum qty + percent off)");
      return;
    }
    saveTagDiscount.mutate(
      {
        shopId,
        input: {
          tagId: offerDraft.tagId,
          tagName: offerDraft.tagId ? undefined : tagName,
          ruleType: offerDraft.ruleType,
          tiers: offerDraft.ruleType === "bogo" ? [] : tiers,
          status: offerDraft.status,
        },
      },
      {
        onSuccess: () => {
          setOfferDraft(null);
          setOfferError("");
        },
        onError: (error) => setOfferError(error.message),
      },
    );
  };

  const addCategory = () => {
    const name = newCategory.trim();
    if (!name) return;
    createCategory.mutate(
      { shopId, name },
      {
        onSuccess: (category) => {
          patchDraft({ category: category.name });
          setNewCategory("");
        },
        onError: (error) => setSaveError(error.message),
      },
    );
  };

  const addTag = () => {
    const name = newTag.trim();
    if (!name || !draft || draft.tags.includes(name)) return;
    patchDraft({ tags: [...draft.tags, name] });
    setNewTag("");
  };

  const saveProduct = () => {
    if (!editing || !draft) return;
    if (!draft.name.trim()) {
      setSaveError("Product name is required");
      return;
    }
    if (!draft.variants.length) {
      setSaveError("Add at least one variant");
      return;
    }
    if (draft.variants.some((variant) => !variant.size.trim())) {
      setSaveError("Every variant needs a size");
      return;
    }

    const input: UpdateManagedProductInput = {
      ...draft,
      name: draft.name.trim(),
      mrp: Number(draft.mrp) || 0,
      status: draft.status,
      tags: draft.tags,
      images: draft.images.map((image) => ({
        url: image.url,
        alt: image.alt,
        kind: image.kind,
      })),
      variants: draft.variants.map((variant) => ({
        id: variant.id,
        size: variant.size.trim(),
        sku: variant.sku.trim() || null,
        barcode: variant.barcode.trim() || null,
        stock: Math.max(0, Math.round(variant.stock)),
        unitPrice: Number(variant.unitPrice) || 0,
        mrp: Number(variant.mrp) || 0,
        purchasePrice:
          variant.purchasePrice === null ? null : Number(variant.purchasePrice) || 0,
        taxPercent:
          variant.taxPercent === null ? null : Number(variant.taxPercent) || 0,
      })),
    };
    updateProduct.mutate(
      { productId: editing.id, input },
      {
        onSuccess: () => {
          setEditing(null);
          setDraft(null);
          setSaveError("");
        },
        onError: (error) => setSaveError(error.message),
      },
    );
  };

  const runUpload = () => {
    if (!selectedFile) return;
    importProducts.mutate(
      { shopId, file: selectedFile, dryRun },
      {
        onSuccess: () => {
          setSelectedFile(null);
          if (fileInput.current) fileInput.current.value = "";
        },
      },
    );
  };

  const report = importProducts.data;
  const galleryImages = (draft?.images ?? [])
    .map((image, index) => ({ image, index }))
    .filter(({ image }) => image.kind === "gallery");
  const sizeChartImages = (draft?.images ?? [])
    .map((image, index) => ({ image, index }))
    .filter(({ image }) => image.kind === "size_chart");

  return (
    <div className="products-view">
      <section className="panel">
        <div className="panel-head">
          <h2>Products · {shopId.toUpperCase()}</h2>
          <div className="panel-head-actions">
            <input
              className="search compact"
              placeholder="Search name, category, SKU or barcode…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <button
              className="btn tiny"
              type="button"
              onClick={() => setShowUpload((open) => !open)}
            >
              Bulk upload
            </button>
          </div>
        </div>

        <div className="bulk-tag-bar">
          <input
            className="search compact"
            list="product-tag-options"
            placeholder="Tag name (e.g. summer-sale)…"
            value={bulkTagName}
            onChange={(e) => setBulkTagName(e.target.value)}
          />
          <datalist id="product-tag-options">
            {(tagOptions ?? []).map((tag) => (
              <option key={tag.id} value={tag.name} />
            ))}
          </datalist>
          <button
            className="btn tiny"
            type="button"
            disabled={bulkTag.isPending || !selectedIds.length || !bulkTagName.trim()}
            onClick={() => applyBulkTag(false)}
          >
            Add tag to selected ({selectedIds.length})
          </button>
          <button
            className="btn tiny"
            type="button"
            disabled={bulkTag.isPending || !total || !bulkTagName.trim()}
            onClick={() => applyBulkTag(true)}
          >
            Add tag to all {total} matching
          </button>
          <button
            className="btn tiny danger"
            type="button"
            disabled={bulkDeleteProducts.isPending || !selectedIds.length}
            onClick={handleBulkDelete}
          >
            Delete selected ({selectedIds.length})
          </button>
          {bulkMessage && <span className="muted tiny">{bulkMessage}</span>}
        </div>

        {showUpload && (
          <div className="bulk-upload">
            <div className="bulk-upload-row">
              <input
                ref={fileInput}
                type="file"
                accept=".csv,text/csv"
                onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
              />
              <label className="check">
                <input
                  type="checkbox"
                  checked={dryRun}
                  onChange={(e) => setDryRun(e.target.checked)}
                />
                Dry run
              </label>
              <button
                className="btn tiny primary"
                type="button"
                disabled={!selectedFile || importProducts.isPending}
                onClick={runUpload}
              >
                {importProducts.isPending ? "Uploading…" : "Upload CSV"}
              </button>
              <button className="btn tiny" type="button" onClick={downloadSample}>
                Download sample CSV
              </button>
            </div>
            <p className="muted tiny">
              CSV is variant-level: one row per product + size. Existing products are
              matched by name and updated; new ones are created.
            </p>
            {importProducts.isError && (
              <p className="notice error">{(importProducts.error as Error).message}</p>
            )}
            {report && (
              <div className="import-report">
                <p className="strong">
                  {report.dry_run ? "Dry run" : "Import"} · {report.rows_read} rows ·{" "}
                  {report.created} created · {report.updated} updated ·{" "}
                  {report.skipped} skipped
                </p>
                {report.errors.length > 0 && (
                  <div className="import-errors">
                    {report.errors.slice(0, 8).map((error) => (
                      <p key={`${error.row}-${error.message}`} className="notice error">
                        Row {error.row}: {error.message}
                      </p>
                    ))}
                    {report.errors.length > 8 && (
                      <p className="muted tiny">
                        +{report.errors.length - 8} more errors
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {isLoading ? (
          <p className="muted pad">Loading products…</p>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th className="check-col">
                    <input
                      type="checkbox"
                      checked={allOnPageSelected}
                      onChange={togglePage}
                      aria-label="Select all products on this page"
                    />
                  </th>
                  <th>Product</th>
                  <th>Category</th>
                  <th className="right">Price</th>
                  <th className="right">MRP ₹</th>
                  <th>Tax %</th>
                  <th>Variants</th>
                  <th className="right">Stock</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {products.map((product) => {
                  const stock = product.variants.reduce(
                    (sum, variant) => sum + Math.max(variant.stock, 0),
                    0,
                  );
                  return (
                    <tr key={product.id}>
                      <td className="check-col">
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(product.id)}
                          onChange={() => toggleSelect(product.id)}
                          aria-label={`Select ${product.name}`}
                        />
                      </td>
                      <td>
                        <p className="strong">{product.name}</p>
                        {product.brand && (
                          <p className="muted tiny">{product.brand}</p>
                        )}
                        {product.tags.length > 0 && (
                          <div className="crm-tags">
                            {product.tags.map((tag) => (
                              <span className="tag-chip" key={tag}>
                                {tag}
                              </span>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="muted">{product.category || "—"}</td>
                      <td className="right strong">{formatINR(product.unitPrice)}</td>
                      <td className="right">
                        <InlineMrpCell
                          product={product}
                          shopId={shopId}
                          onError={(message) => setBulkMessage(message)}
                        />
                      </td>
                      <td>
                        <InlineTaxCell
                          product={product}
                          shopId={shopId}
                          onError={(message) => setBulkMessage(message)}
                        />
                      </td>
                      <td>
                        <span className="badge">{product.variants.length}</span>
                        <span className="muted tiny">
                          {" "}
                          {product.variants.map((variant) => variant.size).join(", ")}
                        </span>
                      </td>
                      <td className="right">{stock}</td>
                      <td>
                        {product.isNotForSale ? (
                          <span className="badge danger">Not for sale</span>
                        ) : product.isOnline ? (
                          <span className="badge mint">Online</span>
                        ) : (
                          <span className="badge">POS only</span>
                        )}
                      </td>
                      <td>
                        <div className="row-actions compact">
                          <button
                            className="btn tiny"
                            onClick={() => openEditor(product)}
                          >
                            Edit
                          </button>
                          <button
                            className="btn tiny danger"
                            type="button"
                            disabled={deleteProduct.isPending}
                            onClick={() => handleDeleteProduct(product)}
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {!products.length && (
                  <tr>
                    <td colSpan={10} className="muted center pad">
                      No products found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}

        <div className="pager">
          <span className="muted tiny">
            {total
              ? `${(data?.offset ?? 0) + 1}–${Math.min((data?.offset ?? 0) + PAGE_SIZE, total)} of ${total}`
              : "0"}{" "}
            products
          </span>
          <div className="pager-buttons">
            <button className="btn tiny" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
              Prev
            </button>
            <span className="muted tiny">Page {page}</span>
            <button
              className="btn tiny"
              disabled={page * PAGE_SIZE >= total}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </button>
          </div>
        </div>
      </section>

      <section className="panel">
        <div className="panel-head">
          <h2>Tag offers · auto-applied at billing</h2>
          <div className="panel-head-actions">
            <button
              className="btn tiny"
              type="button"
              onClick={() => {
                setOfferError("");
                setOfferDraft(blankOffer());
              }}
            >
              + New tag offer
            </button>
          </div>
        </div>

        {!tagDiscounts?.length && !offerDraft && (
          <p className="muted small pad">
            No tag offers yet. Put products on a tag, then create an offer such as
            “Buy 1 get 1 free”, “Buy 1 → 10% off” or “Buy 2 → 30% off”. It applies
            automatically in the POS bill and online checkout.
          </p>
        )}

        {(tagDiscounts ?? []).length > 0 && (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Tag</th>
                  <th>Offer</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {(tagDiscounts ?? []).map((rule) => (
                  <tr key={rule.id}>
                    <td>
                      <span className="tag-chip">{rule.tagName}</span>
                    </td>
                    <td className="strong">{offerSummary(rule)}</td>
                    <td>
                      {rule.status === "active" ? (
                        <span className="badge mint">Active</span>
                      ) : (
                        <span className="badge">Inactive</span>
                      )}
                    </td>
                    <td>
                      <button
                        className="btn tiny"
                        type="button"
                        onClick={() => openOffer(rule)}
                      >
                        Edit
                      </button>{" "}
                      <button
                        className="link danger"
                        type="button"
                        onClick={() => {
                          if (window.confirm(`Delete offer for “${rule.tagName}”?`)) {
                            deleteTagDiscount.mutate({ ruleId: rule.id, shopId });
                          }
                        }}
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {offerDraft && (
          <div className="tag-offer-editor pad">
            <div className="product-form-grid">
              <label>
                <span>Tag</span>
                <input
                  list="offer-tag-options"
                  value={offerDraft.tagName}
                  disabled={Boolean(offerDraft.id)}
                  placeholder="Pick or type a tag name"
                  onChange={(e) =>
                    patchOffer({ tagName: e.target.value, tagId: undefined })
                  }
                />
                <datalist id="offer-tag-options">
                  {(tagOptions ?? []).map((tag) => (
                    <option key={tag.id} value={tag.name} />
                  ))}
                </datalist>
              </label>
              <label>
                <span>Offer type</span>
                <select
                  value={offerDraft.ruleType}
                  onChange={(e) =>
                    patchOffer({
                      ruleType: e.target.value === "bogo" ? "bogo" : "tiered",
                    })
                  }
                >
                  <option value="bogo">Buy 1 get 1 free</option>
                  <option value="tiered">Quantity tiers (% off)</option>
                </select>
              </label>
              <label>
                <span>Status</span>
                <select
                  value={offerDraft.status}
                  onChange={(e) =>
                    patchOffer({
                      status: e.target.value === "inactive" ? "inactive" : "active",
                    })
                  }
                >
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                </select>
              </label>
            </div>

            {offerDraft.ruleType === "tiered" && (
              <div className="tier-editor">
                <p className="muted tiny">
                  Example: min qty 1 → 10% off, min qty 2 → 30% off. The best tier
                  the cart quantity qualifies for applies to all tagged units.
                </p>
                {offerDraft.tiers.map((tier, index) => (
                  <div className="tier-row" key={index}>
                    <label>
                      <span>Buy at least</span>
                      <input
                        type="number"
                        min={1}
                        value={tier.minQty}
                        onChange={(e) =>
                          patchTier(index, { minQty: Number(e.target.value) || 1 })
                        }
                      />
                    </label>
                    <label>
                      <span>Discount %</span>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={tier.percent}
                        onChange={(e) =>
                          patchTier(index, { percent: Number(e.target.value) || 0 })
                        }
                      />
                    </label>
                    <button
                      className="link danger"
                      type="button"
                      onClick={() =>
                        patchOffer({
                          tiers: offerDraft.tiers.filter((_, i) => i !== index),
                        })
                      }
                    >
                      ✕
                    </button>
                  </div>
                ))}
                <button
                  className="btn tiny"
                  type="button"
                  onClick={() =>
                    patchOffer({
                      tiers: [
                        ...offerDraft.tiers,
                        {
                          minQty:
                            (offerDraft.tiers[offerDraft.tiers.length - 1]?.minQty ??
                              0) + 1,
                          percent: 10,
                        },
                      ],
                    })
                  }
                >
                  + Add tier
                </button>
              </div>
            )}

            {offerError && <p className="notice error">{offerError}</p>}
            <div className="row-actions">
              <button
                className="btn primary"
                type="button"
                onClick={saveOffer}
                disabled={saveTagDiscount.isPending}
              >
                {saveTagDiscount.isPending ? "Saving…" : "Save tag offer"}
              </button>
              <button
                className="btn"
                type="button"
                onClick={() => {
                  setOfferDraft(null);
                  setOfferError("");
                }}
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </section>

      {editing && draft && (
        <div className="modal-backdrop" onClick={() => setEditing(null)}>
          <div
            className="modal-card product-edit-modal"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="modal-head">
              <h2>Edit product · {editing.name}</h2>
              <button className="link" onClick={() => setEditing(null)}>
                ✕
              </button>
            </div>

            <div className="product-form-grid">
              <label>
                <span>Name</span>
                <input value={draft.name} onChange={(e) => patchDraft({ name: e.target.value })} />
              </label>
              <label>
                <span>Category</span>
                <select
                  value={draft.category}
                  onChange={(e) => patchDraft({ category: e.target.value })}
                >
                  <option value="">Uncategorised</option>
                  {(categories ?? []).map((category) => (
                    <option key={category.id} value={category.name}>
                      {category.name}
                    </option>
                  ))}
                  {draft.category &&
                    !(categories ?? []).some(
                      (category) => category.name === draft.category,
                    ) && (
                      <option value={draft.category}>{draft.category}</option>
                    )}
                </select>
              </label>
              <label>
                <span>Listing status</span>
                <select
                  value={draft.status}
                  onChange={(e) => patchDraft({ status: e.target.value })}
                >
                  <option value="active">Active (online)</option>
                  <option value="draft">Draft</option>
                  <option value="rejected">Rejected</option>
                  <option value="error">Error</option>
                </select>
              </label>
              <label>
                <span>Brand</span>
                <input value={draft.brand} onChange={(e) => patchDraft({ brand: e.target.value })} />
              </label>
              <label>
                <span>Color</span>
                <input value={draft.color} onChange={(e) => patchDraft({ color: e.target.value })} />
              </label>
              <label>
                <span>Age range</span>
                <input
                  value={draft.ageRange}
                  onChange={(e) => patchDraft({ ageRange: e.target.value })}
                />
              </label>
              <label>
                <span>Gender</span>
                <select
                  value={draft.gender}
                  onChange={(e) => patchDraft({ gender: e.target.value })}
                >
                  <option value="unisex">Unisex</option>
                  <option value="girls">Girls</option>
                  <option value="boys">Boys</option>
                </select>
              </label>
              <label>
                <span>Size system</span>
                <input
                  value={draft.sizeSystem}
                  onChange={(e) => patchDraft({ sizeSystem: e.target.value })}
                />
              </label>
              <label>
                <span>Fit</span>
                <input value={draft.fit} onChange={(e) => patchDraft({ fit: e.target.value })} />
              </label>
              <label>
                <span>Material</span>
                <input
                  value={draft.material}
                  onChange={(e) => patchDraft({ material: e.target.value })}
                />
              </label>
              <label>
                <span>Care</span>
                <input value={draft.care} onChange={(e) => patchDraft({ care: e.target.value })} />
              </label>
              <label>
                <span>Occasion</span>
                <input
                  value={draft.occasion}
                  onChange={(e) => patchDraft({ occasion: e.target.value })}
                />
              </label>
              <label>
                <span>Season</span>
                <input
                  value={draft.season}
                  onChange={(e) => patchDraft({ season: e.target.value })}
                />
              </label>
              <label>
                <span>Unit price ₹</span>
                <input
                  type="number"
                  min={0}
                  value={draft.unitPrice}
                  onChange={(e) => patchDraft({ unitPrice: Number(e.target.value) || 0 })}
                />
              </label>
              <label>
                <span>MRP ₹ (tax-inclusive when POS tax-inclusive)</span>
                <input
                  type="number"
                  min={0}
                  value={draft.mrp}
                  onChange={(e) => patchDraft({ mrp: Number(e.target.value) || 0 })}
                />
              </label>
              <label>
                <span>Price with tax ₹</span>
                <input
                  type="number"
                  min={0}
                  value={draft.priceWithTax}
                  onChange={(e) => patchDraft({ priceWithTax: Number(e.target.value) || 0 })}
                />
              </label>
              <label>
                <span>Tax %</span>
                <input
                  type="number"
                  min={0}
                  value={draft.taxPercent}
                  onChange={(e) => patchDraft({ taxPercent: Number(e.target.value) || 0 })}
                />
              </label>
              <label>
                <span>Purchase price ₹ (cost)</span>
                <input
                  type="number"
                  min={0}
                  value={draft.purchasePrice}
                  onChange={(e) =>
                    patchDraft({ purchasePrice: Number(e.target.value) || 0 })
                  }
                />
              </label>
              <label>
                <span>Safety info</span>
                <input
                  value={draft.safetyInfo}
                  onChange={(e) => patchDraft({ safetyInfo: e.target.value })}
                />
              </label>
              <label className="full">
                <span>Description</span>
                <textarea
                  rows={2}
                  value={draft.description}
                  onChange={(e) => patchDraft({ description: e.target.value })}
                />
              </label>
            </div>

            <div className="variant-editor">
              <div className="panel-head">
                <h3>Variants ({draft.variants.length})</h3>
                <button className="btn tiny" type="button" onClick={addVariant}>
                  + Add variant
                </button>
              </div>
              <div className="variant-rows">
                {draft.variants.map((variant, index) => (
                  <div className="variant-row" key={variant.id ?? `new-${index}`}>
                    <label>
                      <span>Size</span>
                      <input
                        value={variant.size}
                        onChange={(e) => patchVariant(index, { size: e.target.value })}
                      />
                    </label>
                    <label>
                      <span>SKU</span>
                      <input
                        value={variant.sku}
                        onChange={(e) => patchVariant(index, { sku: e.target.value })}
                      />
                    </label>
                    <label>
                      <span>Barcode</span>
                      <input
                        value={variant.barcode}
                        onChange={(e) => patchVariant(index, { barcode: e.target.value })}
                      />
                    </label>
                    <label>
                      <span>Stock</span>
                      <input
                        type="number"
                        min={0}
                        value={variant.stock}
                        onChange={(e) =>
                          patchVariant(index, { stock: Number(e.target.value) || 0 })
                        }
                      />
                    </label>
                    <label>
                      <span>Price ₹</span>
                      <input
                        type="number"
                        min={0}
                        value={variant.unitPrice}
                        onChange={(e) =>
                          patchVariant(index, { unitPrice: Number(e.target.value) || 0 })
                        }
                      />
                    </label>
                    <label>
                      <span>MRP ₹</span>
                      <input
                        type="number"
                        min={0}
                        value={variant.mrp}
                        onChange={(e) =>
                          patchVariant(index, { mrp: Number(e.target.value) || 0 })
                        }
                      />
                    </label>
                    <label title="Blank inherits the product purchase price">
                      <span>Cost ₹</span>
                      <input
                        type="number"
                        min={0}
                        value={variant.purchasePrice ?? ""}
                        placeholder={String(draft.purchasePrice)}
                        onChange={(e) =>
                          patchVariant(index, {
                            purchasePrice:
                              e.target.value === ""
                                ? null
                                : Number(e.target.value) || 0,
                          })
                        }
                      />
                    </label>
                    <label title="Blank inherits the product tax %">
                      <span>Tax %</span>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        step="0.1"
                        value={variant.taxPercent ?? ""}
                        placeholder={String(draft.taxPercent)}
                        onChange={(e) =>
                          patchVariant(index, {
                            taxPercent:
                              e.target.value === ""
                                ? null
                                : Number(e.target.value) || 0,
                          })
                        }
                      />
                    </label>
                    <button
                      className="link danger"
                      type="button"
                      onClick={() => removeVariant(index)}
                    >
                      ✕
                    </button>
                  </div>
                ))}
                {!draft.variants.length && (
                  <p className="muted tiny pad">No variants. Add one to continue.</p>
                )}
              </div>
            </div>

            <p className="muted tiny">
              New products are available online by default. Storefront publication still
              requires approval, a product image, and a size or age range.
            </p>
            <div className="product-toggles">
              <label className="check">
                <input
                  type="checkbox"
                  checked={draft.isOnline}
                  onChange={(e) => patchDraft({ isOnline: e.target.checked })}
                />
                Available online (storefront)
              </label>
              <label className="check">
                <input
                  type="checkbox"
                  checked={draft.isNotForSale}
                  onChange={(e) => patchDraft({ isNotForSale: e.target.checked })}
                />
                Not for sale
              </label>
            </div>

            <div className="inline-fields">
              <input
                placeholder="New category name"
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value)}
              />
              <button
                className="btn tiny"
                type="button"
                disabled={createCategory.isPending || !newCategory.trim()}
                onClick={addCategory}
              >
                + Category
              </button>
            </div>

            <div className="product-tags-editor">
              <span className="muted tiny">Tags</span>
              <div className="tag-chips">
                {draft.tags.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    className="tag-chip"
                    onClick={() =>
                      patchDraft({ tags: draft.tags.filter((value) => value !== tag) })
                    }
                  >
                    {tag} ×
                  </button>
                ))}
                {!draft.tags.length && (
                  <span className="muted tiny">No tags yet</span>
                )}
              </div>
              <div className="inline-fields">
                <input
                  placeholder="Add tag…"
                  value={newTag}
                  onChange={(e) => setNewTag(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      addTag();
                    }
                  }}
                />
                <button className="btn tiny" type="button" onClick={addTag}>
                  Add tag
                </button>
              </div>
              {(tagOptions ?? []).filter((tag) => !draft.tags.includes(tag.name))
                .length > 0 && (
                <div className="tag-suggestions">
                  {(tagOptions ?? [])
                    .filter((tag) => !draft.tags.includes(tag.name))
                    .map((tag) => (
                      <button
                        key={tag.id}
                        type="button"
                        className="tag-chip suggestion"
                        onClick={() => patchDraft({ tags: [...draft.tags, tag.name] })}
                      >
                        + {tag.name}
                      </button>
                    ))}
                </div>
              )}
            </div>

            <ProductImagePicker
              kind="gallery"
              title="Product images"
              hint="Upload product photos or reuse an image already in your library."
              items={galleryImages}
              library={mediaLibrary ?? []}
              uploading={uploadingKind === "gallery"}
              onUpload={handleImageUpload}
              onAdd={addImage}
              onRemove={removeImage}
              onAltChange={updateImageAlt}
            />

            <ProductImagePicker
              kind="size_chart"
              title="Size chart"
              hint="Upload one size chart or reuse an image from the library across multiple products."
              items={sizeChartImages}
              library={mediaLibrary ?? []}
              uploading={uploadingKind === "size_chart"}
              onUpload={handleImageUpload}
              onAdd={addImage}
              onRemove={removeImage}
              onAltChange={updateImageAlt}
            />

            {saveError && <p className="notice error">{saveError}</p>}
            <div className="row-actions">
              <button
                className="btn primary"
                type="button"
                onClick={saveProduct}
                disabled={updateProduct.isPending}
              >
                {updateProduct.isPending ? "Saving…" : "Save product"}
              </button>
              <button className="btn" type="button" onClick={() => setEditing(null)}>
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
