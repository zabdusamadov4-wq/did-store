/* Избранное, скидки и «Мои заказы» */
document.head.insertAdjacentHTML("beforeend", `<style>
.product{position:relative}
.heart{position:absolute;top:8px;right:8px;width:36px;height:36px;border:0;border-radius:50%;background:#fff;box-shadow:0 2px 8px #0003;font-size:18px}
.price s{font-size:12px;color:#958473;font-weight:400}
.sale{background:#d92d45;color:#fff;font-size:11px;border-radius:6px;padding:2px 5px}
#favToggle{margin-bottom:4px}
</style>`);

const EXTRA = {
 ru:{fav:"Избранное", add:"В избранное", my:"Мои заказы", none:"Заказов пока нет", load:"Загружаем заказы...", fail:"Не удалось загрузить заказы",
  st:{new:"Новый", processing:"В обработке", shipped:"Отправлен", completed:"Завершён", cancelled:"Отменён"}},
 uz:{fav:"Sevimlilar", add:"Sevimlilarga", my:"Buyurtmalarim", none:"Hozircha buyurtma yo‘q", load:"Buyurtmalar yuklanmoqda...", fail:"Buyurtmalarni yuklab bo‘lmadi",
  st:{new:"Yangi", processing:"Jarayonda", shipped:"Jo‘natildi", completed:"Yakunlandi", cancelled:"Bekor qilindi"}}
};
translations.ru.ordersInfo = "список ниже";
translations.uz.ordersInfo = "ro‘yxat pastda";

let favs = [];
try { favs = JSON.parse(localStorage.getItem("favs")) || []; } catch {}
let favOnly = false;
const isFav = id => favs.includes(String(id));
const saleHTML = p => Number(p.old_price) > Number(p.price)
 ? ` <s>${money(p.old_price)}</s> <span class="sale">−${Math.round((1 - p.price / p.old_price) * 100)}%</span>` : "";

function toggleFav(id) {
 favs = isFav(id) ? favs.filter(x => x !== String(id)) : [...favs, String(id)];
 try { localStorage.setItem("favs", JSON.stringify(favs)); } catch {}
 renderProducts();
 renderProduct();
}

$("countryTitle").insertAdjacentHTML("beforebegin", `<button class="cat" id="favToggle"></button>`);
$("favToggle").onclick = () => { favOnly = !favOnly; renderProducts(); };

const baseProducts = renderProducts;
renderProducts = function () {
 baseProducts();
 $("favToggle").textContent = "❤️ " + EXTRA[lang].fav + " (" + allProducts.filter(p => isFav(p.id)).length + ")";
 $("favToggle").classList.toggle("active", favOnly);
 document.querySelectorAll("#products .product").forEach(card => {
  const id = card.querySelector("[data-id]").dataset.id;
  const p = findProduct(id);
  if (favOnly && !isFav(id)) { card.remove(); return; }
  card.querySelector(".price").insertAdjacentHTML("beforeend", saleHTML(p));
  const heart = document.createElement("button");
  heart.className = "heart";
  heart.textContent = isFav(id) ? "❤️" : "🤍";
  heart.onclick = () => toggleFav(id);
  card.appendChild(heart);
 });
 if (favOnly && !$("products").children.length) $("products").innerHTML = `<div class="empty">${translations[lang].noResults}</div>`;
};
$("searchInput").removeEventListener("input", baseProducts);
$("searchInput").addEventListener("input", () => renderProducts());

const baseProduct = renderProduct;
renderProduct = function () {
 baseProduct();
 const p = findProduct(openedId);
 const price = document.querySelector("#detailContent .price");
 if (!p || !price) return;
 price.insertAdjacentHTML("beforeend", saleHTML(p));
 const button = document.createElement("button");
 button.className = "cat";
 button.textContent = (isFav(p.id) ? "❤️ " : "🤍 ") + EXTRA[lang].add;
 button.onclick = () => toggleFav(p.id);
 price.after(button);
};

const baseProfile = openProfile;
openProfile = async function () {
 baseProfile();
 if (!tg?.initData) return;
 const e = EXTRA[lang];
 const box = document.createElement("div");
 box.className = "profile-card";
 box.innerHTML = `<div class="profile-name">${e.my}</div><div>${e.load}</div>`;
 $("profileContent").appendChild(box);
 const {data, error} = await db.functions.invoke("clever-function", {body:{action:"my_orders", initData:tg.initData}});
 const list = box.lastElementChild;
 if (error || !data?.orders) { list.textContent = e.fail; return; }
 list.innerHTML = data.orders.map(o => `
  <div class="profile-detail"><b>№${escapeHTML(o.id)} · ${e.st[o.status] || escapeHTML(o.status)}</b><br>
  ${new Date(o.created_at).toLocaleDateString("ru-RU")}<br>
  ${(o.items || []).map(i => escapeHTML([i.name, i.color, i.size].filter(Boolean).join(" · ") + " × " + i.quantity)).join("<br>")}<br>
  <b>${money(o.total_price)}</b></div>`).join("") || e.none;
};


/* Без предоплаты и расчёта на сайте */
PAY.ru.info = "🚚 Доставка: прямо из Китая, срок указан в описании товара. Стоимость доставки зависит от карго. После заявки мы свяжемся с вами.";
PAY.uz.info = "🚚 Yetkazib berish: to‘g‘ridan-to‘g‘ri Xitoydan, muddati mahsulot tavsifida yozilgan. Yetkazish narxi kargoga bog‘liq. Buyurtmadan keyin siz bilan bog‘lanamiz.";
const baseCart = renderCart;
renderCart = function () {
 baseCart();
 $("cartTotal").querySelectorAll("small, br").forEach(el => el.remove());
};

/* Поддержка: покупатель пишет, админ отвечает здесь же */
const CHAT = {
 ru:{title:"Поддержка", inbox:"Сообщения покупателей", ph:"Ваше сообщение", send:"Отправить", me:"Вы", shop:"Магазин", empty:"Сообщений пока нет", fail:"Не получилось. Попробуйте ещё раз."},
 uz:{title:"Yordam", inbox:"Xaridorlar xabarlari", ph:"Xabaringiz", send:"Yuborish", me:"Siz", shop:"Do‘kon", empty:"Hozircha xabar yo‘q", fail:"Xatolik. Qayta urinib ko‘ring."}
};

async function loadChat(box, message) {
 const c = CHAT[lang];
 const {data, error} = await db.functions.invoke("clever-function", {body:{action:"chat", initData:tg.initData, ...message}});
 if (error || !data?.messages) {
  if (message) alert(c.fail); else box.textContent = c.fail;
  return;
 }
 const line = (m, who) => `<div class="profile-detail"><b>${escapeHTML(who)}:</b> ${escapeHTML(m.text)}</div>`;
 const form = to => `<form data-to="${escapeHTML(to)}"><input required maxlength="500" placeholder="${c.ph}"
  style="width:100%;margin:8px 0;padding:12px;font-size:16px;border:1px solid #ccc;border-radius:10px">
  <button class="add">${c.send}</button></form>`;
 if (data.admin) {
  const chats = {};
  data.messages.forEach(m => (chats[m.telegram_id] ||= []).push(m));
  box.innerHTML = Object.entries(chats).map(([id, list]) =>
   `<p><b>${escapeHTML(list.find(m => !m.from_admin)?.name || id)}</b></p>` +
   list.map(m => line(m, m.from_admin ? c.me : m.name)).join("") + form(id)).join("") || c.empty;
 } else {
  box.innerHTML = data.messages.map(m => line(m, m.from_admin ? c.shop : c.me)).join("") + form("");
 }
 box.querySelectorAll("form").forEach(f => f.onsubmit = event => {
  event.preventDefault();
  f.querySelector("button").disabled = true;
  loadChat(box, {text:f.querySelector("input").value, to:f.dataset.to || null})
   .finally(() => f.querySelector("button").disabled = false);
 });
}

const profileWithOrders = openProfile;
openProfile = async function () {
 const done = profileWithOrders();
 if (tg?.initData) {
  const card = document.createElement("div");
  card.className = "profile-card";
  card.innerHTML = `<div class="profile-name"></div><div>...</div>`;
  $("profileContent").appendChild(card);
  const user = tg.initDataUnsafe?.user;
  card.firstChild.textContent = "💬 " + CHAT[lang].title;
  loadChat(card.lastChild);
 }
 await done;
};

/* Большие размеры */
SIZES.splice(SIZES.indexOf("XXL") + 1, 0, "3XL", "4XL", "5XL");

/* Сортировка, «Новинка», похожие товары */
document.head.insertAdjacentHTML("beforeend", `<style>
.new{position:absolute;top:10px;left:10px;background:#0f8a4a;color:#fff;font-size:11px;font-weight:700;border-radius:8px;padding:4px 7px}
#sortSelect{width:100%;padding:11px;margin-bottom:12px;border:1px solid #e9dfd1;border-radius:12px;font:inherit;background:#fff;color:#49382b}
.similar{display:flex;gap:10px;overflow-x:auto;margin:10px 0 20px}
.similar button{flex:none;width:110px;border:0;background:#fff;border-radius:12px;padding:6px;color:#49382b;font-size:12px}
.similar img{width:100%;height:130px;object-fit:cover;border-radius:8px}
</style>`);
const MORE = {
 ru:{def:"Сначала новые", low:"Сначала дешёвые", high:"Сначала дорогие", new:"Новинка", similar:"Похожие товары"},
 uz:{def:"Avval yangilari", low:"Avval arzonlari", high:"Avval qimmatlari", new:"Yangi", similar:"O‘xshash mahsulotlar"}
};
$("products").insertAdjacentHTML("beforebegin", `<select id="sortSelect"></select>`);
$("sortSelect").onchange = () => renderProducts();

const productsBeforeSort = renderProducts;
renderProducts = function () {
 productsBeforeSort();
 const m = MORE[lang], sort = $("sortSelect").value || "def";
 $("sortSelect").innerHTML = ["def","low","high"].map(v => `<option value="${v}">${m[v]}</option>`).join("");
 $("sortSelect").value = sort;
 const cards = [...document.querySelectorAll("#products .product")];
 const productOf = card => findProduct(card.querySelector("[data-id]").dataset.id);
 if (sort !== "def") cards.sort((a, b) => (productOf(a).price - productOf(b).price) * (sort === "low" ? 1 : -1))
  .forEach(card => $("products").appendChild(card));
 cards.forEach(card => {
  if (Date.now() - new Date(productOf(card).created_at) < 7 * 864e5)
   card.insertAdjacentHTML("beforeend", `<span class="new">${m.new}</span>`);
 });
};

const productBeforeSimilar = renderProduct;
renderProduct = function () {
 productBeforeSimilar();
 const p = findProduct(openedId);
 if (!p || !p.category) return;
 const list = allProducts.filter(x => x.category === p.category && x.id !== p.id).slice(0, 8);
 if (!list.length) return;
 $("detailAdd").insertAdjacentHTML("beforebegin", `<b>${MORE[lang].similar}</b><div class="similar">${list.map(x =>
  `<button data-id="${escapeHTML(x.id)}" onclick="openProduct(this.dataset.id)"><img src="${escapeHTML(x.image_url)}" alt="">${escapeHTML(x.name)}<br><b>${money(x.price)}</b></button>`).join("")}</div>`);
};

/* Отдельная кнопка поддержки на главном экране */
document.head.insertAdjacentHTML("beforeend", `<style>
#supportButton{position:fixed;right:14px;bottom:calc(92px + env(safe-area-inset-bottom));z-index:9;border:2px solid #f5c96b;border-radius:30px;padding:13px 17px;background:#c3172f;color:#fff;font-weight:700;box-shadow:0 6px 18px #0005}
</style>`);
document.body.insertAdjacentHTML("beforeend", `<button id="supportButton"></button>`);

function openSupport() {
 const title = CHAT[lang].title;
 $("profileTitle").textContent = "💬 " + title;
 $("profileContent").innerHTML = `<div class="profile-card"><div>...</div></div>`;
 const box = $("profileContent").querySelector(".profile-card div");
 if (tg?.initData) loadChat(box);
 else box.textContent = translations[lang].notTelegram;
 openDrawer("profileDrawer");
}
$("supportButton").onclick = openSupport;

const profileWithChat = openProfile;
openProfile = function () {
 $("profileTitle").textContent = translations[lang].profileTitle;
 return profileWithChat();
};

const languageBeforeSupport = applyLanguage;
applyLanguage = function () {
 languageBeforeSupport();
 $("supportButton").textContent = "💬 " + CHAT[lang].title;
};
$("langBtn").addEventListener("click", () => $("supportButton").textContent = "💬 " + CHAT[lang].title);

applyLanguage();
