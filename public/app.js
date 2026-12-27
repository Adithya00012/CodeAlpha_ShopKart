const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const money = n => '₹' + n.toLocaleString('en-IN');
let user = null, products = [];
let cart = {}, category = '';
try { cart = JSON.parse(localStorage.cart || '{}'); } catch {}

async function api(url, body) {
  const r = await fetch('/api' + url, body && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const data = await r.json();
  if (!r.ok) throw new Error(data.error);
  return data;
}
let timer;
function toast(msg) { $('#toast').textContent = msg; clearTimeout(timer); timer = setTimeout(() => $('#toast').textContent = '', 2500); }
function save() {
  localStorage.cart = JSON.stringify(cart);
  $('#count').textContent = Object.values(cart).reduce((a, b) => a + b, 0);
}
function add(id) {
  const p = products.find(p => p.id === id);
  if ((cart[id] || 0) >= p.stock) return toast('No more stock available');
  cart[id] = (cart[id] || 0) + 1; save(); toast('Added to cart');
}
function header() {
  $('#account').innerHTML = user
    ? `<span>Hello, ${esc(user.name)}</span> <a href="#/orders">Orders</a> <button class="link" data-logout>Sign out</button>`
    : '<a href="#/login">Sign in</a>';
}
const stockText = p => p.stock ? `<button data-add="${p.id}">Add to cart</button>` : '<p>Out of stock</p>';

const views = {
  home() {
    const q = $('#search').value.toLowerCase();
    const list = products.filter(p => (!category || p.category === category) && (p.name + p.category).toLowerCase().includes(q));
    const chips = ['', ...new Set(products.map(p => p.category))].map(c => `<button data-cat="${c}" aria-pressed="${c === category}">${c || 'All'}</button>`).join(' ');
    return `<p>${chips}</p>` + (list.length ? `<div class="grid">${list.map(p => `<article class="card">
      <a href="#/product/${p.id}"><div class="pic"><img src="${esc(p.image)}" alt="" loading="lazy"></div><h3>${esc(p.name)}</h3></a>
      <div class="price">${money(p.price)}</div>${stockText(p)}</article>`).join('')}</div>` : '<p>No products match your search.</p>');
  },
  product(id) {
    const p = products.find(p => p.id === +id);
    if (!p) return '<p>Product not found.</p>';
    return `<div class="panel detail"><div class="pic"><img src="${esc(p.image)}" alt="${esc(p.name)}"></div><div><h1>${esc(p.name)}</h1><p>${esc(p.category)}</p>
      <div class="price">${money(p.price)}</div><p>${esc(p.description)}</p><p>${p.stock} in stock. Cash on delivery.</p>${stockText(p)}</div></div>`;
  },
  cart() {
    const lines = Object.entries(cart).map(([id, qty]) => ({ p: products.find(p => p.id === +id), qty })).filter(l => l.p);
    if (!lines.length) return '<div class="panel">Your cart is empty. <a href="#/">Browse products</a></div>';
    const total = lines.reduce((s, l) => s + l.p.price * l.qty, 0);
    return `<div class="panel">${lines.map(({ p, qty }) => `<div class="row"><span><img class="thumb" src="${esc(p.image)}" alt=""> ${esc(p.name)}</span>
      <span><button data-qty="${p.id}" data-d="-1" aria-label="Remove one">−</button> ${qty} <button data-qty="${p.id}" data-d="1" aria-label="Add one">+</button></span>
      <b>${money(p.price * qty)}</b></div>`).join('')}<p class="price">Total: ${money(total)}</p>
      ${user ? `<form data-form="order"><textarea name="address" rows="3" required minlength="10" placeholder="Delivery address"></textarea><button>Place order (cash on delivery)</button></form>`
        : '<a href="#/login">Sign in to place your order</a>'}</div>`;
  },
  login: () => `<div class="panel"><h2>Sign in</h2><form data-form="login">
    <input name="email" type="email" required placeholder="Email"><input name="password" type="password" required placeholder="Password"><button>Sign in</button></form>
    <p>New here? <a href="#/register">Create an account</a></p></div>`,
  register: () => `<div class="panel"><h2>Create account</h2><form data-form="register"><input name="name" required placeholder="Name">
    <input name="email" type="email" required placeholder="Email"><input name="password" type="password" required minlength="8" placeholder="Password (8+ characters)"><button>Create account</button></form></div>`,
  async orders() {
    if (!user) return views.login();
    const orders = await api('/orders');
    return '<h2>Your orders</h2>' + (orders.map(o => `<div class="panel"><b>Order #${o.id}</b>, ${new Date(o.created + 'Z').toLocaleString('en-IN')}
      ${o.items.map(i => `<div class="row"><span>${esc(i.name)} × ${i.qty}</span><span>${money(i.price * i.qty)}</span></div>`).join('')}
      <p><b>${money(o.total)}</b>. Deliver to: ${esc(o.address)}</p></div>`).join('') || '<p>No orders yet.</p>');
  }
};
async function render() {
  const [, name, id] = location.hash.split('/');
  try { $('#app').innerHTML = await (views[name] || views.home)(id); }
  catch (e) { $('#app').textContent = e.message; }
}

document.addEventListener('click', async e => {
  const d = e.target.dataset;
  if (d.add) add(+d.add);
  if ('cat' in d) { category = d.cat; render(); }
  if (d.qty) {
    if (+d.d > 0) add(+d.qty);
    else if (--cart[d.qty] <= 0) delete cart[d.qty];
    save(); render();
  }
  if ('logout' in d) { await api('/logout', {}); user = null; header(); location.hash = '#/'; render(); }
});
document.addEventListener('submit', async e => {
  e.preventDefault();
  const type = e.target.dataset.form, data = Object.fromEntries(new FormData(e.target));
  const button = e.target.querySelector('button'); button.disabled = true;
  try {
    if (type === 'order') {
      const items = Object.entries(cart).map(([id, qty]) => ({ id: +id, qty }));
      const o = await api('/orders', { ...data, items });
      cart = {}; save(); products = await api('/products'); toast(`Order #${o.id} placed`); location.hash = '#/orders';
    } else {
      user = await api('/' + type, data); header(); location.hash = Object.keys(cart).length ? '#/cart' : '#/';
    }
  } catch (err) { toast(err.message); button.disabled = false; }
});
$('#search').addEventListener('input', () => { if (location.hash !== '#/') location.hash = '#/'; render(); });
addEventListener('hashchange', render);
(async () => { [user, products] = await Promise.all([api('/me'), api('/products')]); header(); save(); render(); })();
