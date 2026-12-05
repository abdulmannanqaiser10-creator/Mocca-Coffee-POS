# MOCCA Digital Menu

Mobile-first guest ordering experience (`Coffee. Thoughtfully Crafted.`) inside the Mocca POS frontend.

## Routes

| Path | Screen |
|------|--------|
| `/` | Home |
| `/menu` | Menu |
| `/product/:id` | Product details |
| `/cart` | Cart |
| `/checkout` | Checkout |
| `/order-confirmed` | Order confirmed |
| `/rewards` | MOCCA Rewards |

Staff POS remains at `/login` → `/pos` or `/admin`.

## Run locally

```bash
npm install --prefix Frontend
npm run dev --prefix Frontend
```

Open `http://localhost:5173/`.

## Build

```bash
npm run build --prefix Frontend
```

## Data

- Catalogue: `src/mocca/data/menu.js`
- Cart state: Zustand + localStorage (`src/mocca/store/cartStore.js`)
- Orders / waiter / rewards: `src/mocca/services/dataService.js` (localStorage + optional `POST /api/guest/*`)

## Deploy

Same Vercel project as the POS app (`mocca-pos-lahore`). SPA rewrites already cover client routes.
