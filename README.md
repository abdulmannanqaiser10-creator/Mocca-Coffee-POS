# Mocca Restaurant POS

Production-ready restaurant Point of Sale system with separate **Backend** and **Frontend** folders, powered by Neon PostgreSQL.

## Features

- Role-based login (Admin / Cashier) with server-side PIN validation
- Cashier POS: live menu, cart, discounts, tax, checkout, receipts, order history
- Admin panel: dashboard, menu, categories, customers, inventory, staff, branches, reports, printers, settings
- Thermal receipt printing (58mm / 80mm) via browser print
- Inventory stock tracking synchronized with sales

## Default PINs (seeded, hashed in DB)

| Role    | PIN  |
|---------|------|
| Cashier | 1234 |
| Admin   | 2468 |

## Local development

```bash
# 1) Install dependencies
npm run install:all

# 2) Configure Backend/.env with DATABASE_URL and JWT_SECRET

# 3) Migrate + seed Neon database
npm run setup:db

# 4) Start API (port 5000)
npm run dev:backend

# 5) Start UI (port 5173)
npm run dev:frontend
```

Open `http://localhost:5173`

## Environment

### Backend `.env`

- `DATABASE_URL` – Neon PostgreSQL connection string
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
