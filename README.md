# 🛒 ShopKart

A minimalist, Amazon-style e-commerce store built with Express.js, SQLite and plain HTML, CSS and JavaScript.

## Features
- Product listing with search and category filters
- Product details page
- Shopping cart that survives page reloads
- User registration, login and logout
- Cash-on-delivery checkout and order history

## Tech stack
| Layer | Technology |
|---|---|
| Frontend | HTML, CSS, JavaScript |
| Backend | Node.js, Express.js |
| Database | SQLite (`node:sqlite`) |
| Product data | DummyJSON API, Open Library Covers API |

## Getting started
Requires Node.js 22.13 or newer, and internet access.

```bash
npm install
npm start
```

Open http://localhost:3000. Products are imported into `store.db` on the first run.

## Environment variables
| Name | Default | Purpose |
|---|---|---|
| `PORT` | `3000` | Server port |
| `DB_FILE` | `store.db` | Database file path |
| `NODE_ENV` | unset | Set to `production` behind HTTPS for secure cookies |

## API
| Method | Endpoint | Description | Login needed |
|---|---|---|---|
| POST | `/api/register` | Create an account | No |
| POST | `/api/login` | Sign in | No |
| POST | `/api/logout` | Sign out | No |
| GET | `/api/me` | Current user | No |
| GET | `/api/products` | All products | No |
| GET | `/api/products/:id` | One product | No |
| POST | `/api/orders` | Place an order | Yes |
| GET | `/api/orders` | Your orders | Yes |

## Security
- Passwords hashed with scrypt
- HttpOnly, SameSite session cookies
- Parameterised SQL queries
- Prices and stock checked on the server, with orders in a transaction
- Rate limiting on login and registration

## Project structure
```
shopkart/
├── public/        # Frontend (index.html, style.css, app.js)
├── db.js          # Database schema and product import
├── server.js      # Express server and API routes
└── package.json
```

## Roadmap
- [ ] Online payments
- [ ] Admin dashboard
- [ ] Password reset and email verification
- [ ] Automated tests