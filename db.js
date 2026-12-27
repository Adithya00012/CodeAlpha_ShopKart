const { DatabaseSync } = require('node:sqlite');
const db = new DatabaseSync(process.env.DB_FILE || 'store.db');
db.exec(`
PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, name TEXT, email TEXT UNIQUE, password TEXT);
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, user_id INTEGER REFERENCES users(id), expires INTEGER);
CREATE TABLE IF NOT EXISTS products(id INTEGER PRIMARY KEY, name TEXT, category TEXT, price INTEGER, stock INTEGER, image TEXT, description TEXT);
CREATE TABLE IF NOT EXISTS orders(id INTEGER PRIMARY KEY, user_id INTEGER REFERENCES users(id), total INTEGER, address TEXT, created TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS order_items(order_id INTEGER REFERENCES orders(id), product_id INTEGER REFERENCES products(id), qty INTEGER, price INTEGER);
`);
const SOURCES = {
  Electronics: ['smartphones', 'laptops'],
  Fashion: ['mens-shoes', 'mens-watches', 'womens-bags'],
  Home: ['furniture', 'home-decoration']
};
const BOOKS = [
  ['Clean Code', 499, '9780132350884'], ['The Pragmatic Programmer', 699, '9780135957059'],
  ['Eloquent JavaScript', 599, '9781593279509'], ['Atomic Habits', 449, '9780735211292'],
  ['The Alchemist', 299, '9780062315007'], ['Deep Work', 399, '9781455586691']
];
// Runs once, when the products table is empty
async function seed() {
  if (db.prepare('SELECT 1 FROM products').get()) return;
  const rows = [];
  for (const [category, slugs] of Object.entries(SOURCES)) for (const slug of slugs) {
    const r = await fetch('https://dummyjson.com/products/category/' + slug, { signal: AbortSignal.timeout(15000) });
    if (!r.ok) throw new Error('Product API returned ' + r.status);
    for (const p of (await r.json()).products.slice(0, 5))
      rows.push([p.title, category, Math.round(p.price * 85), p.stock || 5, p.thumbnail, p.description]);
  }
  for (const [title, price, isbn] of BOOKS)
    rows.push([title, 'Books', price, 30, `https://covers.openlibrary.org/b/isbn/${isbn}-L.jpg`, title + ' (book).']);
  const add = db.prepare('INSERT INTO products(name,category,price,stock,image,description) VALUES(?,?,?,?,?,?)');
  db.exec('BEGIN');
  rows.forEach(r => add.run(...r));
  db.exec('COMMIT');
}
module.exports = db;
db.seed = seed;
