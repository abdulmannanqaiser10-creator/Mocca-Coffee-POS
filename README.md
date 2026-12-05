# Mocca Restaurant POS

Production-ready restaurant Point of Sale system with separate **Backend** and **Frontend** folders, powered by Neon PostgreSQL.

## Features

- Role-based login (Admin / Cashier) with server-side PIN validation
- Cashier POS: live menu, cart, discounts, tax, checkout, receipts, order history
- Admin panel: dashboard, menu, categories, customers, inventory, staff, branches, reports, printers, settings
- Thermal receipt printing (58mm / 80mm) via browser print
- Inventory stock tracking synchronized with sales

## Local development

Requires Node.js 20.19 or newer.

```bash
# 1) Install dependencies
npm run install:all

# 2) Copy Backend/.env.example to Backend/.env and set DATABASE_URL and JWT_SECRET

# 3) Apply schema migrations only (does not seed users or replace menu data)
npm run setup:db

# 4) Start API (port 5000)
npm run dev:backend

# 5) Start UI (port 5173)
npm run dev:frontend
```

Open `http://localhost:5173`

The seed and menu-import commands are deliberately not part of setup: the seed creates starter records and default PINs, while the menu importer replaces unlisted catalog rows. Only run either explicitly after reviewing its effects. A newly migrated empty database needs real branch, staff, and catalog data before users can sign in or use the POS.

## Environment

### Backend `.env`

- `DATABASE_URL` – Neon PostgreSQL connection string (use `sslmode=verify-full`; keep credentials only in `.env`, never in source)
- `JWT_SECRET` – signing secret
- `CORS_ORIGIN` – allowed frontend origin(s), comma-separated
- `TAX_RATE`, `RESTAURANT_NAME`

### Frontend `.env`

- `VITE_API_URL` – leave empty locally (Vite proxies `/api` to the backend). Set to the API origin in split deployments.

## Production

Live app: [https://mocca-pos.vercel.app](https://mocca-pos.vercel.app)

API routes are served under `/api/*` on the same domain. Environment variables configured on Vercel:

- `DATABASE_URL`
- `JWT_SECRET`
- `JWT_EXPIRES_IN`
- `CORS_ORIGIN`
- `TAX_RATE`
- `RESTAURANT_NAME`
- `NODE_ENV=production`

Redeploy:

```bash
vercel --prod --yes
```
