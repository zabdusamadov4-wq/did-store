const SUPABASE_URL = "https://jqsardcceauuxehpwgrg.supabase.co";
const SUPABASE_KEY = "sb_publishable_DomOeXNNcYqR0kbspyJ2Rw_7Les9G-w";
const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

const tg = window.Telegram?.WebApp;
if (tg) { tg.ready(); tg.expand(); }

const SIZES = ["S","M","L","XL","XXL","36","37","38","39","40","41","42","43","44","45","46"];
let allProducts = [];
let loadState = "loading";
let cart = {};
try { cart = JSON.parse(localStorage.getItem("cart")) || {}; } catch {}
let activeCategory = "all";
let activeCountry = "all";
const COUNTRIES = {china:"🇨🇳", usa:"🇺🇸", turkey:"🇹🇷"};
let lang = "ru";
let isAdmin = false;
let selectedSize = null;
let selectedColor = null;
const imagesOf = p => (Array.isArray(p.images) && p.images.length ? p.images : [p.image_url]).filter(Boolean);
/* Расцветки: названия из поля «Цвет» по порядку фото; без названий каждое фото = расцветка */
const colorsOf = p => {
 const names = String(p.color || "").split(/[,;\/]+/).map(c => c.trim()).filter(Boolean);
 if (names.length > 1) return names;
 const images = imagesOf(p);
 return images.length > 1 ? images.map((_, i) => "№" + (i + 1)) : names;
};
const photoFor = (p, color) => imagesOf(p)[colorsOf(p).indexOf(color)] || p.image_url;
let openedId = null;


const $ = id => document.getElementById(id);
const money = v => new Intl.NumberFormat("uz-UZ").format(Number(v)||0) + " so‘m";
const escapeHTML = v => String(v ?? "").replace(/[&<>"']/g, c =>
 ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const findProduct = id => allProducts.find(p => String(p.id) === String(id));
const availableSizes = p => SIZES.filter(s => Number(p.sizes?.[s]) > 0);
const stockFor = (p, size) => size ? Number(p.sizes?.[size] || 0) : Infinity;

function openDrawer(id) { $(id).classList.add("open"); }
function closeDrawer(id) { $(id).classList.remove("open"); }
function goCatalog() { $("catalog").scrollIntoView({behavior:"smooth"}); }

async function checkAdmin() {
 if (!tg?.initData) return false;
 try {
  const response = await fetch(`${SUPABASE_URL}/functions/v1/bright-responder`, {
   method: "POST",
   headers: {"Content-Type":"application/json", "apikey":SUPABASE_KEY},
   body: JSON.stringify({action:"verify_admin", initData:tg.initData})
  });
  const result = await response.json();
  isAdmin = response.ok && result.authorized === true;
 } catch (error) {
  console.error("Admin check failed:", error);
  isAdmin = false;
 }
 return isAdmin;
}

function applyLanguage() {
 const t = translations[lang];
 document.documentElement.lang = lang;
 $("langBtn").textContent = lang === "ru" ? "UZ" : "RU";
 const texts = {heroTitle:t.heroTitle, heroText:t.heroText, heroButton:t.heroButton,
  categoryTitle:t.categories, catalog:t.popular, navHome:t.home, navCatalog:t.catalog,
  navCart:t.cart, navProfile:t.profile, cartTitle:t.cartTitle, checkoutInfo:t.checkout,
  profileTitle:t.profileTitle};
 for (const [id, text] of Object.entries(texts)) $(id).textContent = text;
 $("searchInput").placeholder = t.search;
 $("orderName").placeholder = t.yourName;
 $("orderPhone").placeholder = t.yourPhone;
 $("orderAddress").placeholder = t.yourAddress;
 $("orderButton").textContent = t.send;
 $("countryTitle").textContent = t.countryTitle;
 renderCountries();
 renderCategories();
 renderProducts();
 renderCart();
 renderProduct();
}

function renderCountries() {
 const t = translations[lang];
 const button = (value, label) =>
  `<button class="cat ${activeCountry===value?"active":""}" onclick="chooseCountry('${value}')">${label}</button>`;
 $("countries").innerHTML = button("all", t.allCountries) +
  Object.entries(COUNTRIES).map(([key, flag]) => button(key, flag+" "+t[key])).join("");
}

function chooseCountry(country) {
 activeCountry = country;
 renderCountries();
 renderProducts();
}

function renderCategories() {
 const names = [...new Set(allProducts.map(p => p.category).filter(Boolean))];
 const button = (value, label) =>
  `<button class="cat ${activeCategory===value?"active":""}" data-cat="${escapeHTML(value)}" onclick="chooseCategory(this.dataset.cat)">${escapeHTML(label)}</button>`;
 $("categories").innerHTML = button("all", translations[lang].all) + names.map(n => button(n, n)).join("");
}

function chooseCategory(name) {
 activeCategory = name;
 renderCategories();
 renderProducts();
}

function renderProducts() {
 const box = $("products");
 const t = translations[lang];
 if (loadState !== "ready") {
  box.innerHTML = `<div class="empty">${loadState==="error"?t.error:t.loading}</div>`;
  return;
 }
 const search = $("searchInput").value.toLowerCase().trim();
 const list = allProducts.filter(p =>
  (activeCountry === "all" || p.country === activeCountry) &&
  (activeCategory === "all" || p.category === activeCategory) &&
  `${p.name||""} ${p.category||""}`.toLowerCase().includes(search));
 if (!list.length) {
  box.innerHTML = `<div class="empty">${allProducts.length?t.noResults:t.empty}</div>`;
  return;
 }
 box.innerHTML = list.map(p => `
  <article class="product">
   <img src="${escapeHTML(p.image_url)}" alt="${escapeHTML(p.name)}" data-id="${escapeHTML(p.id)}"
    onclick="openProduct(this.dataset.id)" onerror="this.style.display='none'">
   <div class="product-info">
    <div class="product-name" data-id="${escapeHTML(p.id)}" onclick="openProduct(this.dataset.id)">${escapeHTML(p.name)}</div>
    <div class="product-category">${escapeHTML(p.category)}</div>
    <div class="price">${money(p.price)}</div>
    <button class="add" data-id="${escapeHTML(p.id)}" onclick="addToCart(this.dataset.id)">${t.add}</button>
   </div>
  </article>`).join("");
}

async function loadProducts() {
 try {
  const {data, error} = await db.from("products").select("*").order("created_at", {ascending:false});
  if (error) throw error;
  allProducts = (data || []).filter(p => p.in_stock !== false);
  loadState = "ready";
  syncCart();
 } catch (error) {
  console.error(error);
  loadState = "error";
 }
 renderCategories();
 renderProducts();
 renderCart();
}

/* Убирает из корзины исчезнувшие товары и лишнее количество */
function syncCart() {
 const clean = {};
 for (const item of Object.values(cart)) {
  const id = item.id ?? item.product?.id;
  const p = findProduct(id);
  if (!p) continue;
  const size = item.size || null;
  const quantity = Math.min(item.quantity, stockFor(p, size));
  const color = item.color || null;
  if (quantity > 0) clean[[id, size, color].filter(Boolean).join("-")] = {id, size, color, quantity};
 }
 cart = clean;
}

function openProduct(id) {
 const p = findProduct(id);
 if (!p) return;
 openedId = id;
 const sizes = availableSizes(p);
 selectedSize = sizes.length === 1 ? sizes[0] : null;
 const colors = colorsOf(p);
 selectedColor = colors.length === 1 ? colors[0] : null;
 renderProduct();
 openDrawer("productDrawer");
 document.querySelector("#productDrawer .drawer-content").scrollTop = 0;
 const gallery = document.querySelector(".gallery");
 gallery.scrollLeft = 0;
 showPhotoNumber(gallery);
}

function showPhotoNumber(gallery) {
 const counter = $("photoCount");
 if (counter) counter.textContent = (Math.round(gallery.scrollLeft / gallery.clientWidth) + 1 || 1) + " / " + gallery.children.length;
}

function renderProduct() {
 const p = findProduct(openedId);
 if (!p) return;
 const t = translations[lang];
 const sizes = availableSizes(p);
 const needSize = sizes.length && !selectedSize;
 const colors = colorsOf(p);
 const needColor = colors.length && !selectedColor;
 const images = (Array.isArray(p.images) && p.images.length ? p.images : [p.image_url]).filter(Boolean);
 const position = document.querySelector(".gallery")?.scrollLeft || 0;
 $("detailContent").innerHTML = `
  <div class="gallery" onscroll="showPhotoNumber(this)">${images.map(url =>
   `<img class="detail-img" src="${escapeHTML(url)}" alt="">`).join("")}</div>
  ${images.length > 1 ? `<div class="photo-count" id="photoCount">1 / ${images.length}</div>` : ""}
  <h2>${escapeHTML(p.name)}</h2>
  <div class="price">${money(p.price)}</div>
  ${colors.length?`<b>${t.color}: ${escapeHTML(selectedColor || "")}</b><div class="mini">${colors.map((c, i) =>
   `<button class="swatch ${selectedColor===c?"active":""}" onclick="chooseColor(${i})">${images[i]
     ? `<img src="${escapeHTML(images[i])}" alt="${escapeHTML(c)}">` : ""}<span>${escapeHTML(c)}</span></button>`).join("")}</div>`:""}
  <p class="detail-text">${escapeHTML(p.discription || p.description || t.noDescription)}</p>
  ${sizes.length?`<b>${t.size}:</b><div class="sizes">${sizes.map(s =>
   `<button class="size ${selectedSize===s?"active":""}" onclick="chooseSize('${s}')">${s}</button>`).join("")}</div>`:""}
  <button class="add" id="detailAdd" onclick="addFromProduct()" ${needSize||needColor?"disabled":""}>${needSize?t.chooseSize:needColor?t.color+" ?":t.add}</button>`;
 const gallery = document.querySelector(".gallery");
 gallery.scrollLeft = position;
 showPhotoNumber(gallery);
}

function chooseSize(size) {
 selectedSize = size;
 renderProduct();
}

function chooseColor(index) {
 selectedColor = colorsOf(findProduct(openedId))[index];
 renderProduct();
 const gallery = document.querySelector(".gallery");
 gallery.scrollTo({left:index * gallery.clientWidth, behavior:"smooth"});
}

function addFromProduct() {
 const t = translations[lang];
 $("detailAdd").textContent = putInCart(openedId, selectedSize, selectedColor) ? t.added+" ✓" : t.maxStock;
}

function addToCart(id) {
 const p = findProduct(id);
 if (!p) return;
 if (availableSizes(p).length || colorsOf(p).length > 1) openProduct(id);
 else putInCart(id, null, colorsOf(p)[0] || null);
}

function putInCart(id, size, color) {
 if (!findProduct(id)) return false;
 const key = [id, size, color].filter(Boolean).join("-");
 if (!cart[key]) cart[key] = {id, size, color, quantity:0};
 return changeQty(key, 1);
}

function changeQty(key, delta) {
 const item = cart[key];
 const p = item && findProduct(item.id);
 if (!p) return false;
 const before = item.quantity;
 // остаток по размеру общий для всех цветов
 const others = Object.values(cart).filter(x => x !== item && String(x.id) === String(item.id) && x.size === item.size)
  .reduce((sum, x) => sum + x.quantity, 0);
 item.quantity = Math.min(before + delta, stockFor(p, item.size) - others);
 const changed = item.quantity !== before;
 if (item.quantity <= 0) delete cart[key];
 renderCart();
 return changed;
}

function renderCart() {
 const t = translations[lang];
 $("orderForm").hidden = loadState !== "ready" || !Object.keys(cart).length;
 if (loadState !== "ready") {
  $("cartCount").textContent = 0;
  $("cartTotal").textContent = "";
  $("cartItems").innerHTML = `<div class="status">${loadState==="error"?t.error:t.loading}</div>`;
  return;
 }
 try { localStorage.setItem("cart", JSON.stringify(cart)); } catch {}
 let count = 0, total = 0;
 const rows = Object.entries(cart).map(([key, item]) => {
  const p = findProduct(item.id);
  count += item.quantity;
  total += Number(p.price) * item.quantity;
  return `
   <div class="cart-item">
    <img class="cart-photo" src="${escapeHTML(photoFor(p, item.color))}" alt="">
    <div style="flex:1"><b>${escapeHTML(p.name)}</b><br>
     <small>${item.color?escapeHTML(item.color)+" · ":""}${item.size?t.size+": "+escapeHTML(item.size)+" · ":""}${money(p.price)}</small></div>
    <div class="qty">
     <button data-key="${escapeHTML(key)}" onclick="changeQty(this.dataset.key,-1)">−</button>
     ${item.quantity}
     <button data-key="${escapeHTML(key)}" onclick="changeQty(this.dataset.key,1)">+</button>
    </div>
   </div>`;
 });
 $("cartCount").textContent = count;
 $("cartTotal").textContent = t.total + ": " + money(total);
 $("cartItems").innerHTML = rows.join("") || `<div class="status">${t.emptyCart}</div>`;
}

function openProfile() {
 const t = translations[lang];
 const user = tg?.initDataUnsafe?.user;
 const row = (label, value) => `<div class="profile-detail"><b>${label}:</b> ${escapeHTML(value)}</div>`;
 if (!user) {
  $("profileContent").innerHTML =
   `<div class="profile-card"><div class="avatar">♙</div><div class="profile-name">${t.notTelegram}</div></div>`;
 } else {
  const fullName = [user.first_name, user.last_name].filter(Boolean).join(" ") || t.noName;
  const photo = user.photo_url ? `<img src="${escapeHTML(user.photo_url)}" alt="">` : "♙";
  $("profileContent").innerHTML = `
   <div class="profile-card">
    <div class="avatar">${photo}</div>
    <div class="profile-name">${escapeHTML(fullName)}</div>
    ${row(t.username, user.username ? "@"+user.username : "—")}
    ${row(t.telegramId, user.id)}
    ${row(t.phone, t.phoneInfo)}
    ${row(t.orders, t.ordersInfo)}
   </div>`;
 }
 openDrawer("profileDrawer");
}

$("orderForm").addEventListener("submit", async event => {
 event.preventDefault();
 const t = translations[lang];
 const button = $("orderButton");
 button.disabled = true;
 button.textContent = t.sending;
 $("orderStatus").textContent = "";
 try {
  const {data, error} = await db.functions.invoke("clever-function", {body: {
   initData: tg?.initData || "",
   customer_name: $("orderName").value.trim(),
   phone: $("orderPhone").value.trim(),
   address: $("orderAddress").value.trim(),
   items: Object.values(cart).map(({id, size, color, quantity}) => ({id, size, color, quantity}))
  }});
  if (error) {
   let message = error.message;
   try { message = (await error.context.json()).error || message; } catch {}
   throw new Error(message);
  }
  cart = {};
  renderCart();
  $("orderStatus").textContent = t.sent + data.order_id;
 } catch (error) {
  $("orderStatus").textContent = t.sendError + error.message;
 } finally {
  button.disabled = false;
  button.textContent = translations[lang].send;
 }
});

$("langBtn").addEventListener("click", () => {
 lang = lang === "ru" ? "uz" : "ru";
 applyLanguage();
});
$("searchInput").addEventListener("input", renderProducts);

applyLanguage();
loadProducts();
checkAdmin();


/* snow */
for (let i = 0; i < 25; i++) {
 const flake = document.createElement("span");
 flake.className = "flake";
 flake.textContent = "❄";
 flake.style.left = Math.random()*100 + "vw";
 flake.style.fontSize = 8 + Math.random()*12 + "px";
 flake.style.animationDuration = 7 + Math.random()*8 + "s";
 flake.style.animationDelay = -Math.random()*12 + "s";
 document.body.appendChild(flake);
}
