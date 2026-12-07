/* =========================================================
   ShopKid — shared layout (header/footer) + cart helpers
   ========================================================= */
const CART_KEY = "shopkid_cart";

function getCart() {
  try { return JSON.parse(localStorage.getItem(CART_KEY)) || []; } catch (e) { return []; }
}
function saveCart(c) { localStorage.setItem(CART_KEY, JSON.stringify(c)); updateCartBadge(); }
function cartCount() { return getCart().reduce((n, i) => n + i.qty, 0); }
function addToCart(item) {
  const c = getCart();
  const found = c.find((i) => i.id === item.id && i.size === item.size && i.colour === item.colour);
  if (found) found.qty += item.qty || 1;
  else c.push({ ...item, qty: item.qty || 1 });
  saveCart(c);
}
function updateCartBadge() {
  document.querySelectorAll("[data-cart-count]").forEach((el) => {
    const n = cartCount();
    el.textContent = n;
    el.classList.toggle("hidden", n === 0);
  });
}
function toggleWish(e, btn) { window.SHOPKID.toggleWish(e, btn); }

/* ---------- Header ---------- */
function renderHeader(active = "home") {
  const el = document.getElementById("site-header");
  if (!el) return;
  const { CATEGORIES } = window.SHOPKID;
  el.innerHTML = `
  <div class="bg-ink text-white text-[11px]">
    <div class="max-w-7xl mx-auto px-4 py-1.5 flex items-center justify-between">
      <p class="flex items-center gap-1.5 opacity-90"><span class="text-mint-300">✦</span> One kids-fashion destination · Multiple independent shops</p>
      <div class="hidden sm:flex items-center gap-4 opacity-80">
        <span>🔒 Secure checkout</span><span>↩ Easy returns*</span>
      </div>
    </div>
  </div>
  <header class="sticky top-0 z-40 bg-white/90 backdrop-blur border-b border-black/5">
    <div class="max-w-7xl mx-auto px-4">
      <div class="flex items-center gap-3 h-16">
        <a href="index.html" class="flex items-center gap-2 shrink-0">
          <img src="assets/images/log.png" alt="ShopKid" class="w-9 h-9 rounded-xl object-contain bg-white ring-1 ring-black/5 p-1">
          <span class="font-display text-2xl text-ink hidden sm:block">Shop<span class="text-brand-500">Kid</span></span>
        </a>

        <button onclick="openLocationModal()" class="hidden md:flex items-center gap-1.5 text-xs bg-cream hover:bg-brand-50 rounded-full pl-3 pr-2.5 py-2 border border-black/5">
          <svg class="w-4 h-4 text-brand-500" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M17.657 16.657L13.414 20.9a2 2 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z"/><circle cx="12" cy="11" r="2.5"/></svg>
          <span id="loc-label" class="font-medium text-ink">Bandra West, 400050</span>
          <svg class="w-3.5 h-3.5 text-gray-400" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M19 9l-7 7-7-7"/></svg>
        </button>

        <form action="products.html" class="flex-1 min-w-0">
          <div class="flex items-center gap-2 bg-cream rounded-full px-4 py-2.5 border border-black/5 focus-within:ring-2 focus-within:ring-brand-200">
            <svg class="w-4 h-4 text-gray-400 shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path stroke-linecap="round" d="M21 21l-4.3-4.3"/></svg>
            <input name="q" placeholder="Search frocks, kurta, party wear…" class="bg-transparent outline-none text-sm w-full placeholder:text-gray-400">
          </div>
        </form>

        <div class="flex items-center gap-1">
          <a href="products.html" class="hidden sm:grid place-items-center w-10 h-10 rounded-full hover:bg-cream text-ink" title="Wishlist">
            <svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z"/></svg>
          </a>
          <a href="cart.html" class="relative grid place-items-center w-10 h-10 rounded-full hover:bg-cream text-ink" title="Cart">
            <svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M3 3h2l.4 2M7 13h10l3-8H5.4M7 13L5.4 5M7 13l-2.293 2.293A1 1 0 005.414 17H17"/><circle cx="9" cy="20" r="1"/><circle cx="17" cy="20" r="1"/></svg>
            <span data-cart-count class="hidden absolute -top-0.5 -right-0.5 bg-brand-500 text-white text-[10px] font-bold w-5 h-5 rounded-full grid place-items-center">0</span>
          </a>
          <a href="account.html" class="hidden md:grid place-items-center w-10 h-10 rounded-full hover:bg-cream text-ink" title="Account">
            <svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"/></svg>
          </a>
          <select onchange="if(this.value)location.href=this.value" title="Switch prototype view"
            class="ml-1 text-xs font-semibold bg-ink text-white rounded-full px-3 py-2 cursor-pointer outline-none hover:bg-gray-800">
            <option value="index.html" ${active === "home" ? "selected" : ""}>🛍️ Customer</option>
            <option value="seller.html" ${active === "seller" ? "selected" : ""}>🏬 Shop Owner</option>
            <option value="pos.html" ${active === "pos" ? "selected" : ""}>🧾 POS</option>
            <option value="admin.html" ${active === "admin" ? "selected" : ""}>⚙️ Admin</option>
          </select>
        </div>
      </div>

      <div class="flex items-center gap-1 overflow-x-auto no-scrollbar pb-2 -mt-1">
        ${CATEGORIES.map(
          (c) => `<a href="products.html?cat=${c.key}" class="shrink-0 text-xs font-medium px-3 py-1.5 rounded-full text-gray-600 hover:bg-brand-50 hover:text-brand-600 transition">${c.emoji} ${c.label}</a>`
        ).join("")}
        <span class="w-px h-5 bg-gray-200 mx-1 shrink-0"></span>
        <a href="shops.html" class="shrink-0 text-xs font-semibold px-3 py-1.5 rounded-full text-mint-700 bg-mint-50 hover:bg-mint-100 transition">📍 Shops near you</a>
      </div>
    </div>
  </header>

  <!-- Location modal -->
  <div id="loc-modal" class="fixed inset-0 z-50 hidden">
    <div class="absolute inset-0 bg-black/40" onclick="closeLocationModal()"></div>
    <div class="relative max-w-md mx-auto mt-28 bg-white rounded-2xl shadow-xl p-6">
      <h3 class="font-display text-xl mb-1">Set your location</h3>
      <p class="text-sm text-gray-500 mb-4">Find nearby shops, pickup points and delivery options. <span class="text-brand-500 font-medium">Simulated</span></p>
      <label class="text-xs font-semibold text-gray-500">Area or PIN code</label>
      <input id="loc-input" value="Bandra West, 400050" class="w-full mt-1 mb-3 rounded-xl border border-gray-200 px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-brand-200">
      <button onclick="useCurrentLocation()" class="w-full mb-3 text-sm font-medium text-mint-700 bg-mint-50 hover:bg-mint-100 rounded-xl py-2.5 flex items-center justify-center gap-2 transition">
        <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M12 2v2m0 16v2m10-10h-2M4 12H2m15.071-5.071l-1.414 1.414M8.343 15.657l-1.414 1.414m9.9 0l-1.414-1.414M8.343 8.343L6.929 6.929M16 12a4 4 0 11-8 0 4 4 0 018 0z"/></svg>
        Use my current location (simulated)
      </button>
      <button onclick="saveLocation()" class="w-full bg-brand-500 hover:bg-brand-600 text-white font-semibold rounded-xl py-2.5 transition">Save location</button>
    </div>
  </div>`;
  updateCartBadge();
}

function openLocationModal() { document.getElementById("loc-modal").classList.remove("hidden"); }
function closeLocationModal() { document.getElementById("loc-modal").classList.add("hidden"); }
function useCurrentLocation() { document.getElementById("loc-input").value = "Juhu, 400049 (detected)"; }
function saveLocation() {
  const v = document.getElementById("loc-input").value || "Bandra West, 400050";
  const label = document.getElementById("loc-label");
  if (label) label.textContent = v;
  closeLocationModal();
}

/* ---------- Footer ---------- */
function renderFooter() {
  const el = document.getElementById("site-footer");
  if (!el) return;
  el.innerHTML = `
  <footer class="bg-ink text-gray-300 mt-16">
    <div class="max-w-7xl mx-auto px-4 py-12 grid grid-cols-2 md:grid-cols-5 gap-8">
      <div class="col-span-2 md:col-span-1">
        <div class="flex items-center gap-2 mb-3">
          <img src="assets/images/log.png" alt="ShopKid" class="w-9 h-9 rounded-xl object-contain bg-white p-1">
          <span class="font-display text-2xl text-white">Shop<span class="text-brand-400">Kid</span></span>
        </div>
        <p class="text-sm text-gray-400 leading-relaxed">One kids-fashion shopping destination. Multiple independent sellers. Each shop manages its own business.</p>
        <div class="flex gap-2 mt-4">
          <span class="w-8 h-8 rounded-full bg-white/10 grid place-items-center text-xs">f</span>
          <span class="w-8 h-8 rounded-full bg-white/10 grid place-items-center text-xs">in</span>
          <span class="w-8 h-8 rounded-full bg-white/10 grid place-items-center text-xs">ig</span>
        </div>
      </div>
      <div><h4 class="text-white font-semibold mb-3 text-sm">Shop</h4><ul class="space-y-2 text-sm text-gray-400"><li>About us</li><li>Contact</li><li>Customer support</li><li>Seller registration</li></ul></div>
      <div><h4 class="text-white font-semibold mb-3 text-sm">Help</h4><ul class="space-y-2 text-sm text-gray-400"><li>Return & exchange policy</li><li>Delivery information</li><li>Size guide</li><li>Track order</li></ul></div>
      <div><h4 class="text-white font-semibold mb-3 text-sm">Legal</h4><ul class="space-y-2 text-sm text-gray-400"><li>Terms & conditions</li><li>Privacy policy</li><li>Platform policies</li></ul></div>
      <div class="col-span-2 md:col-span-1">
        <h4 class="text-white font-semibold mb-3 text-sm">Get offers</h4>
        <p class="text-sm text-gray-400 mb-3">New collections & shop offers in your inbox.</p>
        <div class="flex"><input placeholder="Email" class="flex-1 bg-white/10 rounded-l-lg px-3 py-2 text-sm outline-none text-white"><button class="bg-brand-500 px-3 rounded-r-lg text-sm font-semibold text-white">Join</button></div>
      </div>
    </div>
    <div class="border-t border-white/10">
      <div class="max-w-7xl mx-auto px-4 py-4 text-xs text-gray-500 flex flex-col sm:flex-row justify-between gap-2">
        <p>© 2025 ShopKid (Prototype). All shop & product data is demo data.</p>
        <p>Simulated UI · No real orders, payments or APIs connected.</p>
      </div>
    </div>
  </footer>`;
}

document.addEventListener("DOMContentLoaded", () => { updateCartBadge(); });
