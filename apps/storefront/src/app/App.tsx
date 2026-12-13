import { useEffect, type ReactNode } from "react";
import { useStoreCart, cartCount } from "./cart";
import { navigate, parseLocation, useLocation } from "./router";
import { CartView } from "./views/CartView";
import { CheckoutView } from "./views/CheckoutView";
import { HomeView } from "./views/HomeView";
import { OrderView } from "./views/OrderView";
import { ProductView } from "./views/ProductView";
import { ProductsView } from "./views/ProductsView";
import { ShopsView } from "./views/ShopsView";
import { ShopView } from "./views/ShopView";

function NotFound() {
  return (
    <div className="sf-page">
      <div className="sf-empty">
        <p className="sf-empty-emoji">🧭</p>
        <h1>Page not found</h1>
        <button className="sf-btn primary" onClick={() => navigate("/")}>
          Go home
        </button>
      </div>
    </div>
  );
}

export default function App() {
  const location = useLocation();
  const { pathname, searchParams } = parseLocation(location);
  const lines = useStoreCart((state) => state.lines);
  const hydrate = useStoreCart((state) => state.hydrate);
  const count = cartCount(lines);

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  let content: ReactNode;
  const productMatch = pathname.match(/^\/product\/(\d+)$/);
  const shopMatch = pathname.match(/^\/shops\/([^/]+)$/);
  const orderMatch = pathname.match(/^\/order\/([^/]+)$/);

  if (pathname === "/") content = <HomeView />;
  else if (pathname === "/products") content = <ProductsView searchParams={searchParams} />;
  else if (productMatch) content = <ProductView id={Number(productMatch[1])} />;
  else if (pathname === "/shops") content = <ShopsView />;
  else if (shopMatch) content = <ShopView id={decodeURIComponent(shopMatch[1])} />;
  else if (pathname === "/cart") content = <CartView />;
  else if (pathname === "/checkout") content = <CheckoutView />;
  else if (orderMatch)
    content = (
      <OrderView
        reference={decodeURIComponent(orderMatch[1])}
        searchParams={searchParams}
      />
    );
  else content = <NotFound />;

  const navClass = (target: string) =>
    pathname === target || (target !== "/" && pathname.startsWith(target))
      ? "sf-nav-link active"
      : "sf-nav-link";

  return (
    <div className="sf-app">
      <header className="sf-header">
        <div className="sf-header-inner">
          <button className="sf-brand" onClick={() => navigate("/")}>
            <span className="sf-brand-mark">S</span>
            <span>
              <strong>ShopKid</strong>
              <small>kids fashion marketplace</small>
            </span>
          </button>

          <form
            className="sf-search"
            onSubmit={(event) => {
              event.preventDefault();
              const form = event.currentTarget;
              const input = form.elements.namedItem("q") as HTMLInputElement;
              const value = input.value.trim();
              navigate(value ? `/products?q=${encodeURIComponent(value)}` : "/products");
            }}
          >
            <input
              key={location}
              name="q"
              placeholder="Search dresses, tees, shops…"
              defaultValue={searchParams.get("q") ?? ""}
              aria-label="Search products"
            />
            <button type="submit" aria-label="Search">
              🔍
            </button>
          </form>

          <nav className="sf-nav">
            <button className={navClass("/")} onClick={() => navigate("/")}>
              Home
            </button>
            <button className={navClass("/products")} onClick={() => navigate("/products")}>
              Shop
            </button>
            <button className={navClass("/shops")} onClick={() => navigate("/shops")}>
              Shops
            </button>
            <button className="sf-cart-link" onClick={() => navigate("/cart")}>
              🛒 {count > 0 && <span className="sf-cart-badge">{count}</span>}
            </button>
          </nav>
        </div>
      </header>

      <main className="sf-main">{content}</main>

      <footer className="sf-footer">
        <div className="sf-footer-inner">
          <div>
            <strong>ShopKid</strong>
            <p className="sf-muted small">
              A multi-shop kids fashion marketplace. Every order is fulfilled by
              the shop that owns the product.
            </p>
          </div>
          <div className="sf-footer-links">
            <button onClick={() => navigate("/products")}>Shop all</button>
            <button onClick={() => navigate("/shops")}>Nearby shops</button>
            <button onClick={() => navigate("/cart")}>Cart</button>
          </div>
        </div>
        <p className="sf-muted small sf-copyright">
          © {new Date().getFullYear()} ShopKid. Demo storefront — Phase E1.
        </p>
      </footer>
    </div>
  );
}
