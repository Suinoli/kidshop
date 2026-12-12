import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { fetchStoreFacets, fetchStoreProducts } from "@shopkid/api";
import { ProductCard } from "../components/ProductCard";
import { navigate } from "../router";

const SORTS = [
  ["recommended", "Recommended"],
  ["price_asc", "Price: low to high"],
  ["price_desc", "Price: high to low"],
  ["newest", "New arrivals"],
  ["name", "Name"],
];

export function ProductsView({ searchParams }: { searchParams: URLSearchParams }) {
  const query = searchParams.get("q") ?? "";
  const category = searchParams.get("category") ?? "";
  const brand = searchParams.get("brand") ?? "";
  const color = searchParams.get("color") ?? "";
  const occasion = searchParams.get("occasion") ?? "";
  const ageRange = searchParams.get("age_range") ?? "";
  const size = searchParams.get("size") ?? "";
  const sort = searchParams.get("sort") ?? "recommended";
  const minPrice = searchParams.get("min_price") ?? "";
  const maxPrice = searchParams.get("max_price") ?? "";
  const inStock = searchParams.get("in_stock") === "true";
  const offset = Number(searchParams.get("offset") ?? 0) || 0;

  const [search, setSearch] = useState(query);
  const [priceMin, setPriceMin] = useState(minPrice);
  const [priceMax, setPriceMax] = useState(maxPrice);

  const { data: facets } = useQuery({
    queryKey: ["store-facets"],
    queryFn: fetchStoreFacets,
    staleTime: 60_000,
  });

  const filters = {
    q: query,
    category,
    brand,
    color,
    occasion,
    ageRange,
    size,
    inStock,
    sort,
    minPrice: minPrice ? Number(minPrice) : undefined,
    maxPrice: maxPrice ? Number(maxPrice) : undefined,
    limit: 24,
    offset,
  };

  const { data, isLoading } = useQuery({
    queryKey: ["store-products", filters],
    queryFn: () => fetchStoreProducts(filters),
  });

  const setParams = (updates: Record<string, string | undefined>) => {
    const next = new URLSearchParams(searchParams);
    for (const [key, value] of Object.entries(updates)) {
      if (!value) next.delete(key);
      else next.set(key, value);
    }
    if (!("offset" in updates)) next.delete("offset");
    const text = next.toString();
    navigate(`/products${text ? `?${text}` : ""}`);
  };

  const page = Math.floor(offset / 24) + 1;
  const total = data?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / 24));

  return (
    <div className="sf-page sf-listing">
      <aside className="sf-filters">
        <h2>Filters</h2>
        <form
          className="sf-filter-group"
          onSubmit={(event) => {
            event.preventDefault();
            setParams({ q: search.trim() || undefined });
          }}
        >
          <label>
            <span>Search</span>
            <input value={search} onChange={(e) => setSearch(e.target.value)} />
          </label>
        </form>

        <label className="sf-filter-group">
          <span>Category</span>
          <select value={category} onChange={(e) => setParams({ category: e.target.value })}>
            <option value="">All categories</option>
            {(facets?.categories ?? []).map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
        </label>

        <label className="sf-filter-group">
          <span>Brand</span>
          <select value={brand} onChange={(e) => setParams({ brand: e.target.value })}>
            <option value="">All brands</option>
            {(facets?.brands ?? []).map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
        </label>

        <label className="sf-filter-group">
          <span>Size</span>
          <select value={size} onChange={(e) => setParams({ size: e.target.value })}>
            <option value="">All sizes</option>
            {(facets?.sizes ?? []).map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
        </label>

        <label className="sf-filter-group">
          <span>Colour</span>
          <select value={color} onChange={(e) => setParams({ color: e.target.value })}>
            <option value="">All colours</option>
            {(facets?.colors ?? []).map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
        </label>

        <label className="sf-filter-group">
          <span>Occasion</span>
          <select value={occasion} onChange={(e) => setParams({ occasion: e.target.value })}>
            <option value="">All occasions</option>
            {(facets?.occasions ?? []).map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
        </label>

        <label className="sf-filter-group">
          <span>Age group</span>
          <select value={ageRange} onChange={(e) => setParams({ age_range: e.target.value })}>
            <option value="">All ages</option>
            {(facets?.ageRanges ?? []).map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
        </label>

        <div className="sf-filter-group">
          <span>Price</span>
          <div className="sf-price-row">
            <input
              type="number"
              min={0}
              placeholder="Min"
              value={priceMin}
              onChange={(e) => setPriceMin(e.target.value)}
            />
            <input
              type="number"
              min={0}
              placeholder="Max"
              value={priceMax}
              onChange={(e) => setPriceMax(e.target.value)}
            />
            <button
              className="sf-btn small"
              type="button"
              onClick={() =>
                setParams({
                  min_price: priceMin || undefined,
                  max_price: priceMax || undefined,
                })
              }
            >
              Apply
            </button>
          </div>
        </div>

        <label className="sf-check">
          <input
            type="checkbox"
            checked={inStock}
            onChange={(e) => setParams({ in_stock: e.target.checked ? "true" : undefined })}
          />
          In stock only
        </label>

        <button
          className="sf-btn ghost small"
          type="button"
          onClick={() => navigate("/products")}
        >
          Clear filters
        </button>
      </aside>

      <section>
        <div className="sf-listing-head">
          <p className="sf-muted">
            {total} product{total === 1 ? "" : "s"}
            {category ? ` · ${category}` : ""}
          </p>
          <label className="sf-sort">
            <span className="sf-muted">Sort</span>
            <select value={sort} onChange={(e) => setParams({ sort: e.target.value })}>
              {SORTS.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        </div>

        {isLoading ? (
          <p className="sf-muted sf-pad">Loading products…</p>
        ) : (
          <>
            <div className="sf-grid">
              {(data?.items ?? []).map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
            {!data?.items.length && (
              <p className="sf-muted sf-pad">No products match these filters.</p>
            )}
            <div className="sf-pager">
              <button
                className="sf-btn ghost small"
                disabled={page <= 1}
                onClick={() => setParams({ offset: String(Math.max(0, offset - 24)) })}
              >
                ← Prev
              </button>
              <span className="sf-muted">
                Page {page} of {pages}
              </span>
              <button
                className="sf-btn ghost small"
                disabled={page >= pages}
                onClick={() => setParams({ offset: String(offset + 24) })}
              >
                Next →
              </button>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
