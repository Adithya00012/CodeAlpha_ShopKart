const express = require('express');
const crypto = require('crypto');
const db = require('./db');
const app = express();
const WEEK = 7 * 864e5;
const fail = (res, msg, code = 400) => res.status(code).json({ error: msg });
const sha = t => crypto.createHash('sha256').update(t).digest('hex');
const hash = (pw, salt = crypto.randomBytes(16).toString('hex')) => salt + ':' + crypto.scryptSync(pw, salt, 64).toString('hex');

app.use((req, res, next) => {
  res.set({ 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY',
    'Content-Security-Policy': "default-src 'self'; img-src 'self' data: https://cdn.dummyjson.com https://covers.openlibrary.org https://archive.org https://*.archive.org" });
  next();
});
app.use(express.json({ limit: '10kb' }));
app.use(express.static(__dirname + '/public'));

const token = req => /(?:^|; )sid=([a-f0-9]+)/.exec(req.headers.cookie || '')?.[1] || '';
app.use('/api', (req, res, next) => {
  req.user = db.prepare('SELECT u.id,u.name,u.email FROM sessions s JOIN users u ON u.id=s.user_id WHERE token=? AND expires>?').get(sha(token(req)), Date.now());
  next();
});
const auth = (req, res, next) => req.user ? next() : fail(res, 'Please sign in first.', 401);

function login(req, res, user) {
  const t = crypto.randomBytes(32).toString('hex');
  db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(sha(t), user.id, Date.now() + WEEK);
  res.cookie('sid', t, { httpOnly: true, sameSite: 'strict', secure: process.env.NODE_ENV === 'production', maxAge: WEEK });
  res.json({ id: user.id, name: user.name, email: user.email });
}

// Basic brute-force protection (in memory)
const hits = new Map();
setInterval(() => hits.clear(), 15 * 60e3).unref();
const limit = (req, res, next) => {
  const n = (hits.get(req.ip) || 0) + 1; hits.set(req.ip, n);
  n > 30 ? fail(res, 'Too many attempts. Try again later.', 429) : next();
};

app.post('/api/register', limit, (req, res) => {
  const name = String(req.body?.name || '').trim(), email = String(req.body?.email || '').trim().toLowerCase(), pw = String(req.body?.password || '');
  if (!name || !/^\S+@\S+\.\S+$/.test(email) || pw.length < 8) return fail(res, 'Enter a name, a valid email and a password of 8+ characters.');
  if (db.prepare('SELECT 1 FROM users WHERE email=?').get(email)) return fail(res, 'That email is already registered.', 409);
  const r = db.prepare('INSERT INTO users(name,email,password) VALUES(?,?,?)').run(name, email, hash(pw));
  login(req, res, { id: Number(r.lastInsertRowid), name, email });
});
app.post('/api/login', limit, (req, res) => {
  const u = db.prepare('SELECT * FROM users WHERE email=?').get(String(req.body?.email || '').trim().toLowerCase());
  const ok = u && crypto.timingSafeEqual(Buffer.from(u.password), Buffer.from(hash(String(req.body?.password || ''), u.password.split(':')[0])));
  ok ? login(req, res, u) : fail(res, 'Wrong email or password.', 401);
});
app.post('/api/logout', (req, res) => {
  db.prepare('DELETE FROM sessions WHERE token=?').run(sha(token(req)));
  res.clearCookie('sid').json({});
});
app.get('/api/me', (req, res) => res.json(req.user || null));
app.get('/api/products', (req, res) => res.json(db.prepare('SELECT * FROM products').all()));
app.get('/api/products/:id', (req, res) => {
  const p = db.prepare('SELECT * FROM products WHERE id=?').get(Number(req.params.id) || 0);
  p ? res.json(p) : fail(res, 'Product not found.', 404);
});

app.post('/api/orders', auth, (req, res) => {
  const address = String(req.body?.address || '').trim(), items = req.body?.items;
  if (address.length < 10) return fail(res, 'Enter your full delivery address.');
  if (!Array.isArray(items) || !items.length) return fail(res, 'Your cart is empty.');
  db.exec('BEGIN IMMEDIATE');
  try {
    let total = 0;
    const order = db.prepare('INSERT INTO orders(user_id,total,address) VALUES(?,0,?)').run(req.user.id, address).lastInsertRowid;
    for (const { id, qty } of items) {
      const p = Number.isInteger(id) && db.prepare('SELECT * FROM products WHERE id=?').get(id);
      if (!p || !Number.isInteger(qty) || qty < 1) throw new Error('Invalid cart item.');
      if (!db.prepare('UPDATE products SET stock=stock-? WHERE id=? AND stock>=?').run(qty, id, qty).changes) throw new Error(`Only ${p.stock} of ${p.name} left.`);
      db.prepare('INSERT INTO order_items VALUES(?,?,?,?)').run(order, id, qty, p.price); // price comes from DB, never the client
      total += p.price * qty;
    }
    db.prepare('UPDATE orders SET total=? WHERE id=?').run(total, order);
    db.exec('COMMIT');
    res.status(201).json({ id: Number(order), total });
  } catch (e) { db.exec('ROLLBACK'); fail(res, e.message); }
});
app.get('/api/orders', auth, (req, res) => {
  const items = db.prepare('SELECT p.name,i.qty,i.price FROM order_items i JOIN products p ON p.id=i.product_id WHERE order_id=?');
  res.json(db.prepare('SELECT id,total,address,created FROM orders WHERE user_id=? ORDER BY id DESC').all(req.user.id).map(o => ({ ...o, items: items.all(o.id) })));
});

app.use((err, req, res, next) => fail(res, 'Request failed.', err.status || 500));
const PORT = process.env.PORT || 3000;
db.seed()
  .then(() => app.listen(PORT, () => console.log(`http://localhost:${PORT}`)))
  .catch(e => { console.error('Could not load products. Check your internet connection.', e.message); process.exit(1); });
