/**
 * MOCCA Digital Menu — seed catalogue (PKR).
 * Easy to edit: add items, categories, sizes, and add-ons here.
 */

export const TAX_RATE = 0.1;
export const ORDER_ID_START = 1025;
export const CURRENCY = 'PKR';

export const CATEGORIES = [
  'All',
  'Ice Tea',
  'Hot Coffee',
  'Mojitos',
  'Chillies',
  'Frappe',
  'Ice Coffees',
];

const U = (id, sig = 'mocca') =>
  `https://images.unsplash.com/${id}?auto=format&fit=crop&w=800&q=80&sig=${sig}`;

export const ADD_ONS = [
  { id: 'extra-shot', name: 'Extra Shot', price: 100 },
  { id: 'caramel-syrup', name: 'Caramel Syrup', price: 80 },
  { id: 'whipped-cream', name: 'Whipped Cream', price: 80 },
];

export const SIZES = [
  { id: 'regular', name: 'Regular', priceDelta: 0 },
  { id: 'large', name: 'Large', priceDelta: 0 },
  { id: 'xl', name: 'XL', priceDelta: 0 },
];

/** Hero / special product id */
export const SPECIAL_ID = 'caramel-macchiato';

export const MENU_ITEMS = [
  {
    id: 'iced-latte',
    name: 'Iced Latte',
    price: 700,
    category: 'Ice Coffees',
    description: 'Smooth espresso over ice with chilled milk.',
    image: U('photo-1517701604599-bb29b565090c', 'iced-latte'),
  },
  {
    id: 'cappuccino',
    name: 'Cappuccino',
    price: 650,
    category: 'Hot Coffee',
    description: 'Espresso with steamed milk foam.',
    image: U('photo-1572442388796-11668a67e53d', 'cappuccino'),
  },
  {
    id: 'mocha',
    name: 'Mocha',
    price: 750,
    category: 'Ice Coffees',
    description: 'Chocolate and espresso, iced.',
    image: U('photo-1578314675249-a6910f80cc4e', 'mocha'),
  },
  {
    id: 'matcha-latte',
    name: 'Matcha Latte',
    price: 700,
    category: 'Ice Tea',
    description: 'Ceremonial matcha with milk over ice.',
    image: U('photo-1536256263959-770b48d82b0a', 'matcha'),
  },
  {
    id: 'caramel-iced',
    name: 'Caramel Iced Coffee',
    price: 750,
    category: 'Ice Coffees',
    description: 'Iced coffee with caramel drizzle.',
    image: U('photo-1461023058943-07fcbe16d735', 'caramel-iced'),
  },
  {
    id: 'vanilla-latte',
    name: 'Vanilla Latte',
    price: 700,
    category: 'Hot Coffee',
    description: 'Steamed milk latte with vanilla.',
    image: U('photo-1561882468-9110e03e0f78', 'vanilla-latte'),
  },
  {
    id: SPECIAL_ID,
    name: 'Caramel Macchiato',
    price: 750,
    category: 'Hot Coffee',
    description: 'Rich coffee with caramel bliss',
    image: U('photo-1485808191679-5f86510681a2', 'caramel-mac'),
    isSpecial: true,
  },
  {
    id: 'americano',
    name: 'Americano',
    price: 550,
    category: 'Hot Coffee',
    description: 'Espresso diluted with hot water.',
    image: U('photo-1551030173-122aabc4489c', 'americano'),
  },
  {
    id: 'flat-white',
    name: 'Flat White',
    price: 680,
    category: 'Hot Coffee',
    description: 'Velvety microfoam over espresso.',
    image: U('photo-1495474472287-4d71bcdd2085', 'flat-white'),
  },
  {
    id: 'peach-ice-tea',
    name: 'Peach Ice Tea',
    price: 520,
    category: 'Ice Tea',
    description: 'Chilled peach black tea.',
    image: U('photo-1556679343-c7306c1976bc', 'peach-tea'),
  },
  {
    id: 'lemon-ice-tea',
    name: 'Lemon Ice Tea',
    price: 500,
    category: 'Ice Tea',
    description: 'Classic lemon iced tea.',
    image: U('photo-1499637852181-6bea8dcbabb0', 'lemon-tea'),
  },
  {
    id: 'mint-mojito',
    name: 'Mint Mojito',
    price: 650,
    category: 'Mojitos',
    description: 'Fresh mint, lime, soda.',
    image: U('photo-1551538827-9c037cb4f32a', 'mint-mojito'),
  },
  {
    id: 'berry-mojito',
    name: 'Berry Mojito',
    price: 680,
    category: 'Mojitos',
    description: 'Mixed berries with mint and soda.',
    image: U('photo-1514362545857-3bc16c4c7d1b', 'berry-mojito'),
  },
  {
    id: 'chilli-mocha',
    name: 'Chilli Mocha',
    price: 780,
    category: 'Chillies',
    description: 'Spiced chocolate mocha with chilli heat.',
    image: U('photo-1511920170033-f8396924c348', 'chilli-mocha'),
  },
  {
    id: 'spicy-americano',
    name: 'Spicy Americano',
    price: 620,
    category: 'Chillies',
    description: 'Americano with a chilli kick.',
    image: U('photo-1447933601403-0c6688de566e', 'spicy-amer'),
  },
  {
    id: 'espresso-frappe',
    name: 'Espresso Frappe',
    price: 799,
    category: 'Frappe',
    description: 'Blended espresso thickshake.',
    image: U('photo-1572490122747-3968b75cc699', 'espresso-frappe'),
  },
  {
    id: 'caramel-frappe',
    name: 'Caramel Frappe',
    price: 820,
    category: 'Frappe',
    description: 'Caramel blended frappe with cream.',
    image: U('photo-1578314675249-a6910f80cc4e', 'caramel-frappe'),
  },
  {
    id: 'chocolate-frappe',
    name: 'Chocolate Frappe',
    price: 820,
    category: 'Frappe',
    description: 'Rich chocolate ice-blend.',
    image: U('photo-1572490122747-3968b75cc699', 'choc-frappe'),
  },
];

export function formatPKR(amount) {
  const n = Math.round(Number(amount) || 0);
  return `PKR ${n.toLocaleString('en-PK')}`;
}

export function getItemById(id) {
  return MENU_ITEMS.find((i) => i.id === id) || null;
}

export function getSpecialItem() {
  return getItemById(SPECIAL_ID);
}

export function lineUnitPrice({ item, sizeId, addOnIds = [] }) {
  const size = SIZES.find((s) => s.id === sizeId) || SIZES[0];
  const addOnsTotal = ADD_ONS.filter((a) => addOnIds.includes(a.id)).reduce(
    (sum, a) => sum + a.price,
    0
  );
  return Number(item.price) + Number(size.priceDelta || 0) + addOnsTotal;
}
