/* =========================================================
   ShopKid — Prototype mock data + helpers
   All shop names, products, ratings, addresses are DEMO data.
   Wrapped in an IIFE so its top-level helpers don't collide with
   page-level `const` destructuring from the global namespace.
   ========================================================= */
(function () {
"use strict";

function img(label, bg = "fde2e4", fg = "c1121f") {
  const text = encodeURIComponent(label).replace(/%20/g, "+");
  return `https://placehold.co/600x600/${bg}/${fg}?text=${text}`;
}
function cover(label, bg = "fff1cc", fg = "b8860b") {
  const text = encodeURIComponent(label).replace(/%20/g, "+");
  return `https://placehold.co/1200x400/${bg}/${fg}?text=${text}`;
}

const SHOPS = [
  {
    id: "s1",
    slug: "little-bloom-boutique",
    name: "Little Bloom Boutique",
    area: "Bandra West",
    city: "Mumbai",
    distance: 2.1,
    rating: 4.8,
    ratingCount: 214,
    gRating: 4.7,
    gCount: 96,
    platformRating: 4.9,
    platformCount: 118,
    verified: true,
    open: true,
    pickup: true,
    localDelivery: true,
    homeDelivery: true,
    returns: true,
    hours: "10:00 AM – 9:00 PM",
    phone: "+91 90000 11111",
    address: "12, Linking Road, Bandra West, Mumbai 400050",
    image: img("Little Bloom", "fde2e4", "c1121f"),
    cover: "assets/images/shops/little_bloom_cover.png",
    tagline: "Handpicked party frocks & premium kidswear",
    specialities: ["Birthday dresses", "Party frocks", "Girls' ethnic wear", "Premium kidswear"],
    services: ["Home delivery", "Store pickup", "Local delivery", "Eligible returns & exchange", "Customer assistance"],
  },
  {
    id: "s2",
    slug: "tinkle-tots-kids-wear",
    name: "Tinkle Tots Kids Wear",
    area: "Andheri East",
    city: "Mumbai",
    distance: 4.5,
    rating: 4.5,
    ratingCount: 342,
    gRating: 4.4,
    gCount: 210,
    platformRating: 4.6,
    platformCount: 132,
    verified: true,
    open: true,
    pickup: true,
    localDelivery: false,
    homeDelivery: true,
    returns: true,
    hours: "10:30 AM – 8:30 PM",
    phone: "+91 90000 22222",
    address: "45, Chakala Road, Andheri East, Mumbai 400069",
    image: img("Tinkle Tots", "e2ece9", "2a9d8f"),
    cover: "assets/images/shops/tinkle_tots_cover.png",
    tagline: "Everyday comfort wear for active kids",
    specialities: ["Baby clothing", "Everyday fashion", "Budget-friendly kidswear", "Boys' wear"],
    services: ["Home delivery", "Store pickup", "Eligible returns & exchange"],
  },
  {
    id: "s3",
    slug: "chhota-trends",
    name: "Chhota Trends",
    area: "Powai",
    city: "Mumbai",
    distance: 6.2,
    rating: 4.3,
    ratingCount: 188,
    gRating: 4.2,
    gCount: 74,
    platformRating: 4.4,
    platformCount: 114,
    verified: true,
    open: false,
    pickup: true,
    localDelivery: true,
    homeDelivery: true,
    returns: true,
    hours: "11:00 AM – 9:00 PM",
    phone: "+91 90000 33333",
    address: "88, Hiranandani Gardens, Powai, Mumbai 400076",
    image: img("Chhota Trends", "e8e0f5", "6d28d9"),
    cover: "assets/images/shops/chhota_trends_cover.png",
    tagline: "Trendy ethnic & casual picks",
    specialities: ["Girls' ethnic wear", "Wedding collections", "Casual wear", "Accessories"],
    services: ["Home delivery", "Local delivery", "Store pickup", "Eligible returns & exchange"],
  },
  {
    id: "s4",
    slug: "mini-munchkin-store",
    name: "Mini Munchkin Store",
    area: "Juhu",
    city: "Mumbai",
    distance: 3.4,
    rating: 4.6,
    ratingCount: 156,
    gRating: 4.5,
    gCount: 63,
    platformRating: 4.7,
    platformCount: 93,
    verified: false,
    open: true,
    pickup: true,
    localDelivery: true,
    homeDelivery: true,
    returns: true,
    hours: "10:00 AM – 8:00 PM",
    phone: "+91 90000 44444",
    address: "21, Juhu Tara Road, Juhu, Mumbai 400049",
    image: img("Mini Munchkin", "fff1cc", "b8860b"),
    cover: "assets/images/shops/mini_munchkin_cover.png",
    tagline: "Cute little things for little ones",
    specialities: ["Baby clothing", "Birthday dresses", "Boys' festive wear", "Footwear"],
    services: ["Home delivery", "Store pickup", "Local delivery", "Eligible returns & exchange"],
  },
  {
    id: "s5",
    slug: "angelic-kids-couture",
    name: "Angelic Kids Couture",
    area: "Dadar West",
    city: "Mumbai",
    distance: 7.8,
    rating: 4.9,
    ratingCount: 97,
    gRating: 4.8,
    gCount: 41,
    platformRating: 4.9,
    platformCount: 56,
    verified: true,
    open: true,
    pickup: false,
    localDelivery: true,
    homeDelivery: true,
    returns: false,
    hours: "11:00 AM – 8:30 PM",
    phone: "+91 90000 55555",
    address: "5, Ranade Road, Dadar West, Mumbai 400028",
    image: img("Angelic Couture", "dbeafe", "1d4ed8"),
    cover: "assets/images/shops/angelic_couture_cover.png",
    tagline: "Designer couture for special occasions",
    specialities: ["Premium kidswear", "Wedding collections", "Boys' ethnic wear", "Festive wear"],
    services: ["Home delivery", "Local delivery", "Customer assistance"],
  },
];

/* ---- rich shop profile details (all DEMO data) ---- */
const SHOP_DETAILS = {
  s1: {
    logo: img("LB", "fde2e4", "c1121f"),
    established: 2016,
    owner: "Meera Kapoor",
    sizeRange: "0–12 years",
    languages: ["English", "Hindi", "Marathi"],
    payments: ["UPI", "Cards", "Cash"],
    about: [
      "Little Bloom Boutique opened in 2016 as a two-rack store on Linking Road with one idea: party wear that looks premium but still lets a child run, sit and spill juice.",
      "We hand-pick every frock, lehenga and first-birthday set ourselves, mostly from small workshops in Mumbai and Surat. If it scratches, itches or has a fussy zip, it does not reach the shelf.",
      "Bring your little one in for a trial — the fitting room has a kid-height mirror, a stool, and a bench for tired parents.",
    ],
    gallery: ["assets/images/shops/little-bloom-gallery-1.png", "assets/images/shops/little-bloom-gallery-2.png", "assets/images/shops/little-bloom-gallery-3.png"],
    amenities: ["Trial room", "Kids play corner", "Gift wrapping", "Stroller friendly", "Card & UPI payments"],
    delivery: {
      home: "Home delivery in 1–2 days",
      pickup: "Pickup ready in 2 hours",
      local: "Same-day delivery within 5 km",
    },
    returnPolicy: "7-day exchange on unused items with tags. Custom-stitched or altered pieces are final sale.",
    stats: { followers: "1,240", sold: "3,800+", response: "~10 min" },
    faqs: [
      { q: "Can I try the dress before buying?", a: "Yes — store trials are free. Just walk in during shop hours; no appointment needed." },
      { q: "Do you stitch custom sizes?", a: "We do for ethnic wear and birthday frocks. Allow 5–7 days, and note that custom pieces cannot be returned." },
      { q: "Is the fabric safe for sensitive skin?", a: "All our cottons and linings are pre-washed and AZO-free tested. Ask the counter for the fabric card." },
    ],
  },
  s2: {
    logo: img("TT", "e2ece9", "2a9d8f"),
    established: 2014,
    owner: "Rakesh Nair",
    sizeRange: "0–14 years",
    languages: ["English", "Hindi", "Malayalam"],
    payments: ["UPI", "Cards", "Cash"],
    about: [
      "Tinkle Tots is the neighbourhood shop parents come back to for the boring-but-essential stuff: school tees, cotton shorts, socks and sleepwear.",
      "Founded in 2014 in Andheri East, we stock fast-moving basics in every size from newborn to 14 years, and restock the popular lines every fortnight.",
      "Everything is checked by hand for loose stitching and rough seams before it goes out — kids should be able to climb, not just look nice.",
    ],
    gallery: ["assets/images/shops/gallery_store_front.png", "assets/images/shops/shop_banner_cover.png", "assets/images/shops/little-bloom-gallery-2.png"],
    amenities: ["Bulk / school orders", "Size exchange counter", "Cash on delivery", "Parking nearby"],
    delivery: {
      home: "Home delivery in 2–3 days",
      pickup: "Pickup ready in 4 hours",
      local: "Not available at this shop",
    },
    returnPolicy: "10-day size exchange with bill. Innerwear and socks are non-returnable for hygiene reasons.",
    stats: { followers: "890", sold: "5,100+", response: "~25 min" },
    faqs: [
      { q: "Do you take school bulk orders?", a: "Yes, for 10+ pieces. Call the shop and ask for the bulk desk — turnaround is 3–5 days." },
      { q: "Can I exchange the size later?", a: "Within 10 days, with the bill and original tags, as long as it has not been washed." },
      { q: "Do you stock the same style in bigger sizes?", a: "Most basics run 0–14 years. Ask us and we will confirm stock for the size you need." },
    ],
  },
  s3: {
    logo: img("CT", "e8e0f5", "6d28d9"),
    established: 2019,
    owner: "Sana Shaikh",
    sizeRange: "1–14 years",
    languages: ["English", "Hindi", "Urdu"],
    payments: ["UPI", "Cards", "Cash"],
    about: [
      "Chhota Trends started in a small Powai studio in 2019, styling kids for weddings, Eid and every festival in between.",
      "We keep a tight edit of ethnic sets, shararas and everyday casuals, refreshed with new drops before every wedding season.",
      "Our staff will happily mix pieces from different sets — most parents end up building an outfit rather than buying one.",
    ],
    gallery: ["assets/images/shops/little-bloom-gallery-1.png", "assets/images/shops/gallery_store_front.png", "assets/images/shops/little-bloom-gallery-3.png"],
    amenities: ["Styling help", "Trial room", "Gift wrapping", "Card & UPI payments"],
    delivery: {
      home: "Home delivery in 1–2 days",
      pickup: "Pickup ready in 3 hours",
      local: "Same-day local delivery under 8 km",
    },
    returnPolicy: "5-day exchange on unused items with tags. Sale and festive-season pieces are exchange-only within 48 hours.",
    stats: { followers: "1,510", sold: "2,200+", response: "~15 min" },
    faqs: [
      { q: "Can you style a full wedding outfit?", a: "Yes — bring the event dates and we will put together 2–3 options across sets, dupattas and accessories." },
      { q: "Are festive pieces available after the season?", a: "Some are, at reduced prices. The freshest drops sell out within a fortnight." },
      { q: "Do you have plus sizes for older kids?", a: "We stock up to 14 years, and can source larger fits on request in 5–7 days." },
    ],
  },
  s4: {
    logo: img("MM", "fff1cc", "b8860b"),
    established: 2021,
    owner: "Priya Deshmukh",
    sizeRange: "0–10 years",
    languages: ["English", "Hindi", "Marathi"],
    payments: ["UPI", "Cards", "Cash"],
    about: [
      "Mini Munchkin is a small, cheerful Juhu store for the first few years — soft cotton, easy zips, and clothes that survive a wash cycle.",
      "We opened in 2021 with newborn sets, birthday dresses, footwear and little accessories, all chosen for comfort first.",
      "It is a two-person shop, so you will usually be helped by Priya herself, with honest advice about what actually fits.",
    ],
    gallery: ["assets/images/shops/little-bloom-gallery-2.png", "assets/images/shops/shop_banner_cover.png", "assets/images/shops/gallery_store_front.png"],
    amenities: ["Baby changing area", "Gift wrapping", "Trial room", "Card & UPI payments"],
    delivery: {
      home: "Home delivery in 2 days",
      pickup: "Pickup ready in 2 hours",
      local: "Same-day delivery within 4 km",
    },
    returnPolicy: "7-day exchange on unused items with tags. Footwear must be unworn and in the original box.",
    stats: { followers: "640", sold: "1,400+", response: "~20 min" },
    faqs: [
      { q: "Do you sell gift sets for baby showers?", a: "Yes — pick a set or build your own basket from onesies, booties and muslin wraps." },
      { q: "Is there parking?", a: "Street parking is usually easy on Juhu Tara Road, and there is a paid lot 100 m away." },
      { q: "Can I reserve an item for pickup?", a: "Message the shop and we will hold it for the day." },
    ],
  },
  s5: {
    logo: img("AK", "dbeafe", "1d4ed8"),
    established: 2011,
    owner: "Karim & Ayesha Merchant",
    sizeRange: "2–16 years",
    languages: ["English", "Hindi", "Gujarati"],
    payments: ["UPI", "Cards", "Bank transfer"],
    about: [
      "Angelic Kids Couture has been dressing children for big occasions since 2011, from first birthdays to family weddings.",
      "We work with a small set of karigars for hand embroidery, so most couture pieces are made to order and finished in our Dadar workshop.",
      "Expect a slower, more personal process: a consultation, fabric options, measurements, and a fitting before the final handover.",
    ],
    gallery: ["assets/images/shops/little-bloom-gallery-3.png", "assets/images/shops/little-bloom-gallery-1.png", "assets/images/shops/shop_banner_cover.png"],
    amenities: ["Made-to-order couture", "Personal consultation", "Fittings by appointment", "Home delivery"],
    delivery: {
      home: "Home delivery in 2–4 days (ready pieces)",
      pickup: "Pickup by appointment",
      local: "Local delivery under 10 km",
    },
    returnPolicy: "Made-to-order and couture pieces are non-returnable. Ready-to-wear pieces can be exchanged within 3 days if unused.",
    stats: { followers: "2,050", sold: "980+", response: "~45 min" },
    faqs: [
      { q: "How long does a made-to-order outfit take?", a: "Typically 2–3 weeks, longer in wedding season. Rush orders are possible depending on the karigar's queue." },
      { q: "Is there a trial or fitting?", a: "Yes, one fitting is included. We usually schedule it 4–5 days before the event." },
      { q: "Can I see fabric options before ordering?", a: "Book a consultation and we will lay out the swatches available for your dates." },
    ],
  },
};
SHOPS.forEach((s) => Object.assign(s, SHOP_DETAILS[s.id] || {}));

const CATEGORIES = [
  { key: "girls", label: "Girls", emoji: "👗", color: "fde2e4", image: "assets/images/girls.png" },
  { key: "boys", label: "Boys", emoji: "👕", color: "dbeafe", image: "assets/images/boy.png" },
  { key: "baby", label: "Baby Clothing", emoji: "🧸", color: "fff1cc", image: "assets/images/baby_clothing.png" },
  { key: "birthday", label: "Birthday & Party", emoji: "🎂", color: "fce7f3", image: "assets/images/birthday_and_party.png" },
  { key: "ethnic", label: "Ethnic Wear", emoji: "🪔", color: "e8e0f5", image: "assets/images/ethnic_ware.png" },
  { key: "casual", label: "Casual Wear", emoji: "👖", color: "e2ece9", image: "assets/images/casual_ware.png" },
  { key: "festive", label: "Festive Wear", emoji: "✨", color: "fef3c7", image: "assets/images/fastive_ware.png" },
  { key: "accessories", label: "Accessories", emoji: "🎀", color: "ffe4e6", image: "assets/images/accessories.png" },
];

const AGE_GROUPS = ["0–12 months", "1–2 years", "2–4 years", "4–6 years", "6–10 years", "10–14 years"];
const SIZES = ["0-3M", "6-12M", "2Y", "3Y", "4Y", "5Y", "6Y", "8Y", "10Y", "12Y"];

// image palette helpers
const pal = {
  pink: ["fde2e4", "c1121f"],
  mint: ["e2ece9", "2a9d8f"],
  cream: ["fff1cc", "b8860b"],
  lav: ["e8e0f5", "6d28d9"],
  blue: ["dbeafe", "1d4ed8"],
  rose: ["fce7f3", "9d174d"],
};

let _pid = 1;
function p(o) {
  return {
    id: "p" + _pid++,
    rating: 4.6,
    reviews: 24,
    badge: null,
    description: "Soft, comfortable and crafted for little ones. A customer favourite at this shop.",
    material: "100% soft cotton",
    care: "Gentle machine wash · Do not bleach · Warm iron",
    ...o,
  };
}

const PRODUCTS = [
  // Shop 1 — Little Bloom Boutique
  p({ name: "Party Princess Tulle Frock", shopId: "s1", category: "birthday", gender: "girls", age: "2–4 years", sizes: ["2Y", "3Y", "4Y", "5Y"], colours: ["Blush Pink", "Lilac"], price: 1299, mrp: 1799, rating: 4.8, reviews: 41, badge: "Bestseller", image: img("Tulle Frock", ...pal.pink), description: "A dreamy layered tulle frock with satin sash — made for birthdays and parties." }),
  p({ name: "Rainbow Ruffle Dress", shopId: "s1", category: "girls", gender: "girls", age: "4–6 years", sizes: ["3Y", "4Y", "5Y", "6Y"], colours: ["Multicolour"], price: 999, mrp: 1399, rating: 4.7, reviews: 28, image: img("Ruffle Dress", ...pal.rose) }),
  p({ name: "Boys Denim Dungaree Set", shopId: "s1", category: "casual", gender: "boys", age: "2–4 years", sizes: ["2Y", "3Y", "4Y"], colours: ["Indigo"], price: 1199, mrp: 1499, rating: 4.5, reviews: 19, image: img("Dungaree Set", ...pal.blue) }),
  p({ name: "Floral Cotton Frock", shopId: "s1", category: "casual", gender: "girls", age: "1–2 years", sizes: ["2Y", "3Y"], colours: ["Mint Floral", "Yellow"], price: 799, mrp: 999, rating: 4.6, reviews: 33, image: img("Floral Frock", ...pal.mint) }),
  p({ name: "Ethnic Lehenga Choli", shopId: "s1", category: "ethnic", gender: "girls", age: "4–6 years", sizes: ["4Y", "5Y", "6Y", "8Y"], colours: ["Maroon", "Royal Blue"], price: 2499, mrp: 2999, rating: 4.9, reviews: 22, badge: "New", image: img("Lehenga Choli", ...pal.lav) }),
  p({ name: "Baby Onesie Bundle (3-pack)", shopId: "s1", category: "baby", gender: "unisex", age: "0–12 months", sizes: ["0-3M", "6-12M"], colours: ["Pastel Mix"], price: 599, mrp: 899, rating: 4.7, reviews: 51, image: img("Baby Onesies", ...pal.cream) }),

  // Shop 2 — Tinkle Tots
  p({ name: "Superhero Print Tee", shopId: "s2", category: "casual", gender: "boys", age: "4–6 years", sizes: ["3Y", "4Y", "5Y", "6Y"], colours: ["Red", "Navy"], price: 499, mrp: 699, rating: 4.4, reviews: 62, badge: "Bestseller", image: img("Superhero Tee", ...pal.blue) }),
  p({ name: "Dinosaur Jogger Set", shopId: "s2", category: "casual", gender: "boys", age: "2–4 years", sizes: ["2Y", "3Y", "4Y"], colours: ["Olive", "Grey"], price: 899, mrp: 1199, rating: 4.5, reviews: 37, image: img("Jogger Set", ...pal.mint) }),
  p({ name: "Glitter Party Gown", shopId: "s2", category: "birthday", gender: "girls", age: "4–6 years", sizes: ["4Y", "5Y", "6Y", "8Y"], colours: ["Rose Gold"], price: 2199, mrp: 2799, rating: 4.6, reviews: 18, image: img("Party Gown", ...pal.rose) }),
  p({ name: "Festive Kurta Pyjama", shopId: "s2", category: "festive", gender: "boys", age: "4–6 years", sizes: ["4Y", "6Y", "8Y"], colours: ["Cream", "Gold"], price: 1299, mrp: 1699, rating: 4.7, reviews: 26, image: img("Kurta Pyjama", ...pal.cream) }),
  p({ name: "Cloud Baby Romper", shopId: "s2", category: "baby", gender: "unisex", age: "0–12 months", sizes: ["0-3M", "6-12M"], colours: ["Sky", "White"], price: 449, mrp: 649, rating: 4.8, reviews: 44, image: img("Baby Romper", ...pal.blue) }),
  p({ name: "Butterfly Hair Clips (Set of 6)", shopId: "s2", category: "accessories", gender: "girls", age: "2–4 years", sizes: ["One Size"], colours: ["Multicolour"], price: 199, mrp: 299, rating: 4.3, reviews: 71, image: img("Hair Clips", ...pal.rose) }),

  // Shop 3 — Chhota Trends
  p({ name: "Striped Casual Shirt", shopId: "s3", category: "casual", gender: "boys", age: "6–10 years", sizes: ["6Y", "8Y", "10Y"], colours: ["Blue Stripe", "Green Stripe"], price: 699, mrp: 999, rating: 4.3, reviews: 29, image: img("Casual Shirt", ...pal.blue) }),
  p({ name: "Twirl Skater Dress", shopId: "s3", category: "girls", gender: "girls", age: "4–6 years", sizes: ["3Y", "4Y", "5Y", "6Y"], colours: ["Coral", "Mint"], price: 1099, mrp: 1499, rating: 4.6, reviews: 35, badge: "New", image: img("Skater Dress", ...pal.pink) }),
  p({ name: "Embroidered Ethnic Gown", shopId: "s3", category: "ethnic", gender: "girls", age: "6–10 years", sizes: ["6Y", "8Y", "10Y"], colours: ["Teal", "Maroon"], price: 1899, mrp: 2399, rating: 4.5, reviews: 21, image: img("Ethnic Gown", ...pal.lav) }),
  p({ name: "Summer Shorts (Pack of 2)", shopId: "s3", category: "casual", gender: "boys", age: "4–6 years", sizes: ["3Y", "4Y", "5Y"], colours: ["Beige/Khaki"], price: 549, mrp: 799, rating: 4.2, reviews: 48, image: img("Shorts Pack", ...pal.cream) }),
  p({ name: "TuTu Party Frock", shopId: "s3", category: "birthday", gender: "girls", age: "2–4 years", sizes: ["2Y", "3Y", "4Y"], colours: ["Pink", "White"], price: 1499, mrp: 1999, rating: 4.7, reviews: 30, image: img("TuTu Frock", ...pal.rose) }),
  p({ name: "Soft Cotton Pyjama Set", shopId: "s3", category: "casual", gender: "unisex", age: "4–6 years", sizes: ["4Y", "6Y", "8Y"], colours: ["Navy", "Grey"], price: 649, mrp: 899, rating: 4.4, reviews: 52, image: img("Pyjama Set", ...pal.mint) }),

  // Shop 4 — Mini Munchkin
  p({ name: "Birthday Prince Suit Set", shopId: "s4", category: "birthday", gender: "boys", age: "2–4 years", sizes: ["2Y", "3Y", "4Y", "5Y"], colours: ["Navy", "Ivory"], price: 1799, mrp: 2399, rating: 4.8, reviews: 27, badge: "Bestseller", image: img("Prince Suit", ...pal.blue) }),
  p({ name: "Ruffle Swim Dress", shopId: "s4", category: "girls", gender: "girls", age: "4–6 years", sizes: ["3Y", "4Y", "5Y", "6Y"], colours: ["Aqua", "Coral"], price: 899, mrp: 1199, rating: 4.4, reviews: 16, image: img("Swim Dress", ...pal.mint) }),
  p({ name: "Knitted Baby Cardigan", shopId: "s4", category: "baby", gender: "unisex", age: "0–12 months", sizes: ["0-3M", "6-12M"], colours: ["Cream", "Grey"], price: 699, mrp: 999, rating: 4.7, reviews: 39, image: img("Cardigan", ...pal.cream) }),
  p({ name: "Kids Denim Jacket", shopId: "s4", category: "casual", gender: "boys", age: "6–10 years", sizes: ["6Y", "8Y", "10Y"], colours: ["Light Blue"], price: 1099, mrp: 1499, rating: 4.5, reviews: 23, image: img("Denim Jacket", ...pal.blue) }),
  p({ name: "Sequin Party Dress", shopId: "s4", category: "birthday", gender: "girls", age: "4–6 years", sizes: ["4Y", "5Y", "6Y", "8Y"], colours: ["Silver", "Gold"], price: 1999, mrp: 2599, rating: 4.6, reviews: 20, image: img("Sequin Dress", ...pal.rose) }),
  p({ name: "Canvas Sneakers", shopId: "s4", category: "accessories", gender: "unisex", age: "4–6 years", sizes: ["8", "10", "12", "1", "2"], colours: ["White", "Black"], price: 799, mrp: 1099, rating: 4.3, reviews: 57, image: img("Sneakers", ...pal.cream) }),

  // Shop 5 — Angelic Kids Couture
  p({ name: "Velvet Festive Lehenga", shopId: "s5", category: "festive", gender: "girls", age: "6–10 years", sizes: ["6Y", "8Y", "10Y", "12Y"], colours: ["Wine", "Emerald"], price: 3499, mrp: 4499, rating: 4.9, reviews: 14, badge: "Premium", image: img("Velvet Lehenga", ...pal.lav) }),
  p({ name: "Silk Sherwani Set", shopId: "s5", category: "festive", gender: "boys", age: "6–10 years", sizes: ["6Y", "8Y", "10Y"], colours: ["Gold", "Maroon"], price: 3999, mrp: 4999, rating: 4.8, reviews: 11, image: img("Sherwani Set", ...pal.cream) }),
  p({ name: "Lace Christening Gown", shopId: "s5", category: "baby", gender: "girls", age: "0–12 months", sizes: ["0-3M", "6-12M"], colours: ["Ivory"], price: 2599, mrp: 3299, rating: 4.9, reviews: 8, image: img("Christening Gown", ...pal.cream) }),
  p({ name: "Designer Birthday Gown", shopId: "s5", category: "birthday", gender: "girls", age: "6–10 years", sizes: ["6Y", "8Y", "10Y"], colours: ["Champagne", "Rose"], price: 2999, mrp: 3799, rating: 4.8, reviews: 17, image: img("Designer Gown", ...pal.rose) }),
  p({ name: "Winter Wool Coat", shopId: "s5", category: "casual", gender: "unisex", age: "4–6 years", sizes: ["4Y", "6Y", "8Y"], colours: ["Camel", "Grey"], price: 1899, mrp: 2499, rating: 4.6, reviews: 19, image: img("Wool Coat", ...pal.cream) }),
  p({ name: "Pearl Headband", shopId: "s5", category: "accessories", gender: "girls", age: "2–4 years", sizes: ["One Size"], colours: ["Pearl White"], price: 399, mrp: 599, rating: 4.7, reviews: 31, image: img("Pearl Headband", ...pal.pink) }),
];

/* ---------- Real image mapping (assets/images) ---------- */
const IMG = {
  babyFrock: "assets/images/baby-frock.png",
  boy: "assets/images/boy.png",
  festive: "assets/images/image-big-banner.png",
  beach: "assets/images/image-large.png",
  banner: "assets/images/banner.png",
  heroTall: "assets/images/image-big.png",
  map: "assets/images/map.png",
  mapStore: "assets/images/map-store-location.png",
  mapMulti: "assets/images/map-multiple-store-location.png",
  logo: "assets/images/log.png",
  // shop banners & gallery (assets/images/shops)
  shopsDir: "assets/images/shops/",
  shopDefaultCover: "assets/images/shops/shop_banner_cover.png",
  shopFront: "assets/images/shops/gallery_store_front.png",
  serviceIcons: "assets/images/shops/service-icons.png",
};
SHOPS.forEach((s) => { s.image = IMG.logo; });
const SHOP_COVERS = {
  s1: "assets/images/shops/little_bloom_cover.png",
  s2: "assets/images/shops/tinkle_tots_cover.png",
  s3: "assets/images/shops/chhota_trends_cover.png",
  s4: "assets/images/shops/mini_munchkin_cover.png",
  s5: "assets/images/shops/angelic_couture_cover.png",
};
SHOPS.forEach((s) => { s.cover = SHOP_COVERS[s.id] || IMG.shopDefaultCover; });
PRODUCTS.forEach((p) => {
  if (p.category === "festive" || p.category === "ethnic") p.image = IMG.festive;
  else if (p.gender === "boys") p.image = IMG.boy;
  else if (p.category === "casual") p.image = IMG.beach;
  else p.image = IMG.babyFrock;
});

/* ---------- Reviews (clearly demo data) ---------- */
const PLATFORM_REVIEWS = [
  { user: "Neha S.", rating: 5, text: "Beautiful stitching and the fabric is so soft. My daughter loved her birthday frock!", date: "2 days ago", verified: true },
  { user: "Rohit M.", rating: 4, text: "Good quality for the price. Delivery was quick and packaging was neat.", date: "1 week ago", verified: true },
  { user: "Ayesha K.", rating: 5, text: "Exactly as shown in pictures. Will definitely order again from this shop.", date: "2 weeks ago", verified: true },
];
const GOOGLE_REVIEWS = [
  { user: "Priya R.", rating: 4.7, text: "Lovely collection of party wear. Staff was very helpful with sizing.", date: "1 month ago" },
  { user: "Sameer T.", rating: 4.6, text: "Great variety and reasonable prices. Store is well maintained.", date: "2 months ago" },
];

/* ---------- Financial / dashboard sample data ---------- */
const DASHBOARD = {
  todaySales: 18450,
  monthSales: 342800,
  onlineSales: 214600,
  offlineSales: 128200,
  newOrders: 7,
  awaitingPacking: 4,
  readyPickup: 2,
  completed: 126,
  returns: 3,
  earnings: 298400,
  pendingSettlement: 18600,
  activeProducts: 6,
  lowStock: 3,
};

const SHOP_ORDERS = [
  { id: "SK-2041", date: "05 Dec, 10:24 AM", customer: "Ananya K.", items: 2, amount: 2298, payment: "Paid", method: "Home delivery", status: "New" },
  { id: "SK-2040", date: "05 Dec, 09:12 AM", customer: "Vikram S.", items: 1, amount: 1299, payment: "Paid", method: "Store pickup", status: "Accepted" },
  { id: "SK-2038", date: "04 Dec, 06:41 PM", customer: "Meera J.", items: 3, amount: 3199, payment: "Paid", method: "Home delivery", status: "Processing" },
  { id: "SK-2035", date: "04 Dec, 02:05 PM", customer: "Karan P.", items: 1, amount: 999, payment: "COD", method: "Local delivery", status: "Ready for pickup" },
  { id: "SK-2031", date: "03 Dec, 11:30 AM", customer: "Sana R.", items: 2, amount: 1798, payment: "Paid", method: "Home delivery", status: "Shipped" },
  { id: "SK-2022", date: "02 Dec, 04:18 PM", customer: "Deepak L.", items: 1, amount: 2499, payment: "Paid", method: "Home delivery", status: "Delivered" },
];

const EXPENSES = [
  { id: 1, category: "Rent", amount: 35000, date: "01 Dec 2025", method: "Bank transfer", notes: "December shop rent" },
  { id: 2, category: "Staff salary", amount: 42000, date: "01 Dec 2025", method: "Bank transfer", notes: "2 staff members" },
  { id: 3, category: "Packaging", amount: 2600, date: "02 Dec 2025", method: "UPI", notes: "Boxes & tissue paper" },
  { id: 4, category: "Electricity", amount: 5400, date: "03 Dec 2025", method: "Auto-debit", notes: "November bill" },
  { id: 5, category: "Marketing", amount: 8000, date: "04 Dec 2025", method: "Card", notes: "Instagram ads" },
];

const PLATFORM = {
  totalShops: 5,
  activeShops: 4,
  pendingApprovals: 2,
  totalCustomers: 12480,
  totalProducts: 30,
  activeProducts: 27,
  totalOrders: 1864,
  gmv: 4820000,
  platformEarnings: 361500,
  pendingSettlements: 84200,
  disputes: 5,
};

const ADMIN_SHOPS = [
  { id: "s1", name: "Little Bloom Boutique", owner: "Priya Sharma", area: "Bandra West", products: 6, status: "Active", applied: "12 Nov 2025", rating: 4.8 },
  { id: "s2", name: "Tinkle Tots Kids Wear", owner: "Amit Verma", area: "Andheri East", products: 6, status: "Active", applied: "03 Oct 2025", rating: 4.5 },
  { id: "s3", name: "Chhota Trends", owner: "Sneha Iyer", area: "Powai", products: 6, status: "Active", applied: "21 Sep 2025", rating: 4.3 },
  { id: "s4", name: "Mini Munchkin Store", owner: "Farah Khan", area: "Juhu", products: 6, status: "Pending", applied: "28 Nov 2025", rating: 4.6 },
  { id: "s5", name: "Angel Kids Couture", owner: "Rita Desai", area: "Dadar West", products: 6, status: "Active", applied: "10 Aug 2025", rating: 4.9 },
  { id: "s6", name: "Tiny Threads", owner: "Rahul Nair", area: "Thane", products: 0, status: "Pending", applied: "01 Dec 2025", rating: null },
  { id: "s7", name: "Bachpan Boutique", owner: "Kavita Rao", area: "Navi Mumbai", products: 0, status: "Suspended", applied: "15 Jul 2025", rating: 3.9 },
];

/* ---------- Customers (CRM demo data) ---------- */
const CUSTOMERS = [
  { id: "c1", name: "Ananya Kapoor", mobile: "+91 98200 11223", visits: 9, lastVisit: "05 Dec 2025", memberSince: "Jun 2024", spend: 18450, orders: 9, fav: "Party frocks", channel: "POS + Online", notes: "Birthday in March · prefers pastel shades", history: [{ date: "05 Dec 2025", amount: 2298, items: 2 }, { date: "21 Nov 2025", amount: 1299, items: 1 }, { date: "02 Oct 2025", amount: 3199, items: 3 }] },
  { id: "c2", name: "Vikram Shah", mobile: "+91 98330 44556", visits: 4, lastVisit: "05 Dec 2025", memberSince: "Feb 2025", spend: 4996, orders: 4, fav: "Boys casual", channel: "POS", notes: "Buys for two sons aged 4 and 7", history: [{ date: "05 Dec 2025", amount: 1299, items: 1 }, { date: "12 Sep 2025", amount: 1499, items: 2 }, { date: "30 Jul 2025", amount: 999, items: 1 }] },
  { id: "c3", name: "Meera Joshi", mobile: "+91 99201 77889", visits: 12, lastVisit: "04 Dec 2025", memberSince: "Nov 2023", spend: 32180, orders: 14, fav: "Ethnic wear", channel: "POS + Online", notes: "VIP · festive bulk buyer", history: [{ date: "04 Dec 2025", amount: 3199, items: 3 }, { date: "18 Oct 2025", amount: 5499, items: 2 }, { date: "01 Sep 2025", amount: 2199, items: 1 }] },
  { id: "c4", name: "Karan Patel", mobile: "+91 98111 22334", visits: 2, lastVisit: "04 Dec 2025", memberSince: "Aug 2025", spend: 1798, orders: 2, fav: "Baby clothing", channel: "POS", notes: "New parent · interested in gift packs", history: [{ date: "04 Dec 2025", amount: 999, items: 1 }, { date: "15 Aug 2025", amount: 799, items: 1 }] },
  { id: "c5", name: "Sana Rizvi", mobile: "+91 97690 55667", visits: 6, lastVisit: "03 Dec 2025", memberSince: "Mar 2024", spend: 11250, orders: 7, fav: "Festive wear", channel: "Online", notes: "Prefers home delivery", history: [{ date: "03 Dec 2025", amount: 1798, items: 2 }, { date: "11 Nov 2025", amount: 2599, items: 1 }, { date: "20 Aug 2025", amount: 1299, items: 1 }] },
  { id: "c6", name: "Deepak Lal", mobile: "+91 99870 99112", visits: 1, lastVisit: "02 Dec 2025", memberSince: "Dec 2025", spend: 2499, orders: 1, fav: "Birthday", channel: "Online", notes: "First purchase · came from Instagram ad", history: [{ date: "02 Dec 2025", amount: 2499, items: 1 }] },
  { id: "c7", name: "Farah Khan", mobile: "+91 98209 33445", visits: 5, lastVisit: "28 Nov 2025", memberSince: "Jan 2025", spend: 8795, orders: 5, fav: "Girls casual", channel: "POS", notes: "Sensitive to synthetic fabrics", history: [{ date: "28 Nov 2025", amount: 1899, items: 2 }, { date: "09 Nov 2025", amount: 999, items: 1 }, { date: "22 Jun 2025", amount: 1597, items: 2 }] },
  { id: "c8", name: "Neha Sethi", mobile: "+91 98670 66778", visits: 3, lastVisit: "22 Nov 2025", memberSince: "Apr 2025", spend: 5297, orders: 3, fav: "Accessories", channel: "POS + Online", notes: "Loyalty tier: Silver", history: [{ date: "22 Nov 2025", amount: 1999, items: 2 }, { date: "05 Oct 2025", amount: 1299, items: 1 }, { date: "19 May 2025", amount: 1999, items: 3 }] },
];

/* Cross-store / cross-sell demo helpers */
const CROSS_SELL_RATE = 0.08; // 8% commission (configurable in production)
function mockStock(id) {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) % 97;
  return h % 7; // deterministic 0..6, 0 = out of stock
}

/* ---------- Helpers ---------- */
function formatINR(n) {
  return "₹" + Number(n).toLocaleString("en-IN");
}
function getShop(id) {
  return SHOPS.find((s) => s.id === id);
}
function getProduct(id) {
  return PRODUCTS.find((x) => x.id === id);
}
function stars(rating) {
  const full = Math.round(rating);
  let out = "";
  for (let i = 0; i < 5; i++) out += `<span class="${i < full ? "text-amber-400" : "text-gray-300"}">★</span>`;
  return `<span class="text-xs tracking-tight">${out}</span>`;
}
function discountPct(p) {
  if (!p.mrp || p.mrp <= p.price) return 0;
  return Math.round(((p.mrp - p.price) / p.mrp) * 100);
}

function productCard(p) {
  const shop = getShop(p.shopId);
  const d = discountPct(p);
  return `
    <a href="product.html?id=${p.id}" data-shop="${p.shopId}" data-cat="${p.category}" data-gender="${p.gender}"
       data-price="${p.price}" data-size="${p.sizes.join(",")}" data-rating="${p.rating}"
       class="product-card group block bg-white rounded-2xl overflow-hidden ring-1 ring-black/5 hover:shadow-xl hover:-translate-y-0.5 transition duration-200">
      <div class="relative aspect-square bg-rose-50 overflow-hidden">
        <img src="${p.image}" alt="${p.name}" class="w-full h-full object-cover group-hover:scale-105 transition duration-300">
        ${d ? `<span class="absolute top-2 left-2 bg-rose-500 text-white text-[11px] font-bold px-2 py-0.5 rounded-full">${d}% OFF</span>` : ""}
        ${p.badge ? `<span class="absolute top-2 right-10 bg-white/90 text-[11px] font-bold px-2 py-0.5 rounded-full text-rose-600 ring-1 ring-rose-200">${p.badge}</span>` : ""}
        <button onclick="toggleWish(event,this)" class="absolute top-1.5 right-1.5 w-8 h-8 grid place-items-center rounded-full bg-white/85 hover:bg-white text-gray-400 hover:text-rose-500 transition">
          <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z"/></svg>
        </button>
      </div>
      <div class="p-3">
        <div class="flex items-center gap-1 text-[11px] text-gray-500">
          <span class="truncate">${shop.name}</span>
          <span>·</span>
          <span>${shop.distance} km</span>
          ${shop.verified ? `<span class="text-mint-600">✓</span>` : ""}
        </div>
        <h3 class="text-sm font-semibold text-ink leading-snug mt-0.5 line-clamp-1">${p.name}</h3>
        <div class="flex flex-wrap gap-1 mt-1.5">
          ${p.sizes.slice(0, 4).map((s) => `<span class="text-[10px] text-gray-500 border border-gray-200 rounded px-1 py-0.5">${s}</span>`).join("")}
          ${p.sizes.length > 4 ? `<span class="text-[10px] text-gray-400">+${p.sizes.length - 4}</span>` : ""}
        </div>
        <div class="flex items-baseline gap-1.5 mt-2">
          <span class="font-bold text-ink">${formatINR(p.price)}</span>
          ${d ? `<span class="text-xs text-gray-400 line-through">${formatINR(p.mrp)}</span>` : ""}
        </div>
        <div class="flex items-center gap-1 mt-1">${stars(p.rating)}<span class="text-[11px] text-gray-400">(${p.reviews})</span></div>
      </div>
    </a>`;
}

function toggleWish(e, btn) {
  e.preventDefault();
  e.stopPropagation();
  btn.classList.toggle("text-rose-500");
  btn.classList.toggle("text-gray-400");
  const path = btn.querySelector("path");
  if (btn.classList.contains("text-rose-500")) {
    path.setAttribute("fill", "currentColor");
    btn.classList.add("scale-110");
    setTimeout(() => btn.classList.remove("scale-110"), 150);
  } else {
    path.setAttribute("fill", "none");
  }
}

window.SHOPKID = {
  SHOPS, PRODUCTS, CATEGORIES, AGE_GROUPS, SIZES, SHOP_ORDERS, EXPENSES,
  PLATFORM, ADMIN_SHOPS, PLATFORM_REVIEWS, GOOGLE_REVIEWS, DASHBOARD,
  CUSTOMERS, CROSS_SELL_RATE, mockStock,
  IMG, formatINR, getShop, getProduct, stars, discountPct, productCard, toggleWish, img,
};

/* expose a couple of helpers used by inline onclick handlers */
window.toggleWish = toggleWish;

})();

