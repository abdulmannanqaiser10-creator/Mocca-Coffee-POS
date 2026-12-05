const express = require('express');
const { authenticate, requireRole } = require('../middleware/auth');
const asyncHandler = require('../utils/asyncHandler');
const pool = require('../db/pool');

const auth = require('../controllers/authController');
const categories = require('../controllers/categoriesController');
const menu = require('../controllers/menuController');
const orders = require('../controllers/ordersController');
const customers = require('../controllers/customersController');
const inventory = require('../controllers/inventoryController');
const staff = require('../controllers/staffController');
const branches = require('../controllers/branchesController');
const reports = require('../controllers/reportsController');
const settings = require('../controllers/settingsController');
const printers = require('../controllers/printersController');
const expenses = require('../controllers/expensesController');
const shifts = require('../controllers/shiftsController');
const srb = require('../controllers/srbController');
const ingredients = require('../controllers/ingredientsController');
const suppliers = require('../controllers/suppliersController');
const purchases = require('../controllers/purchasesController');
const recipes = require('../controllers/recipesController');
const tables = require('../controllers/tablesController');
const rewards = require('../controllers/rewardsController');
const rewardOffers = require('../controllers/rewardOffersController');
const digitalMenu = require('../controllers/digitalMenuController');
const inventoryBuild = require('../controllers/inventoryBuildController');
const router = express.Router();

router.get(
  '/health',
  asyncHandler(async (req, res) => {
    await pool.query('SELECT 1');
    res.json({
      success: true,
      message: 'Mocca POS API is running',
      database: 'connected',
      time: new Date().toISOString(),
    });
  })
);

router.post('/auth/login', auth.login);
router.get('/auth/me', authenticate, auth.me);

router.get('/categories', authenticate, categories.list);
router.get('/categories/:id', authenticate, categories.getOne);
router.post('/categories', authenticate, requireRole('admin'), categories.create);
router.put('/categories/:id', authenticate, requireRole('admin'), categories.update);
router.delete('/categories/:id', authenticate, requireRole('admin'), categories.remove);

router.get('/menu', authenticate, menu.list);
router.get('/menu/:id', authenticate, menu.getOne);
router.post('/menu', authenticate, requireRole('admin'), menu.create);
router.put('/menu/:id', authenticate, requireRole('admin'), menu.update);
router.delete('/menu/:id', authenticate, requireRole('admin'), menu.remove);

router.get('/orders', authenticate, orders.list);
router.get('/orders/admin', authenticate, requireRole('admin'), orders.adminList);
router.get('/orders/admin/:id', authenticate, requireRole('admin'), orders.adminGetOne);
router.delete('/orders/admin/:id', authenticate, requireRole('admin'), orders.adminSoftDelete);
router.get('/orders/:id', authenticate, orders.getOne);
router.post('/orders', authenticate, requireRole('admin', 'cashier'), orders.create);
router.post(
  '/orders/:id/cancel',
  authenticate,
  requireRole('admin', 'cashier'),
  orders.cancel
);

router.get('/shifts/today-sales', authenticate, requireRole('admin', 'cashier'), shifts.todaySales);
router.get('/shifts/current', authenticate, requireRole('admin', 'cashier'), shifts.current);
router.get('/shifts', authenticate, requireRole('admin', 'cashier'), shifts.list);
router.get('/shifts/:id', authenticate, requireRole('admin', 'cashier'), shifts.getOne);
router.post('/shifts/open', authenticate, requireRole('admin', 'cashier'), shifts.openShift);
router.post('/shifts/close', authenticate, requireRole('admin', 'cashier'), shifts.closeShift);

router.get('/customers', authenticate, customers.list);
router.get('/customers/:id', authenticate, customers.getOne);
router.post('/customers', authenticate, requireRole('admin', 'cashier'), customers.create);
router.put('/customers/:id', authenticate, requireRole('admin'), customers.update);
router.delete('/customers/:id', authenticate, requireRole('admin'), customers.remove);

router.get('/inventory', authenticate, requireRole('admin'), inventory.list);
router.get(
  '/inventory/available-items',
  authenticate,
  requireRole('admin'),
  inventory.availableMenuItems
);
router.post('/inventory', authenticate, requireRole('admin'), inventory.create);
router.post('/inventory/adjust', authenticate, requireRole('admin'), inventory.adjust);
router.put(
  '/inventory/:menuItemId',
  authenticate,
  requireRole('admin'),
  inventory.updateThreshold
);
router.delete(
  '/inventory/:menuItemId',
  authenticate,
  requireRole('admin'),
  inventory.remove
);

router.get('/staff', authenticate, requireRole('admin'), staff.list);
router.post('/staff', authenticate, requireRole('admin'), staff.create);
router.put('/staff/pins', authenticate, requireRole('admin'), staff.changePins);
router.put('/staff/:id', authenticate, requireRole('admin'), staff.update);
router.delete('/staff/:id', authenticate, requireRole('admin'), staff.remove);

router.get('/branches', authenticate, requireRole('admin'), branches.list);
router.post('/branches', authenticate, requireRole('admin'), branches.create);
router.put('/branches/:id', authenticate, requireRole('admin'), branches.update);
router.delete('/branches/:id', authenticate, requireRole('admin'), branches.remove);

router.get('/reports/dashboard', authenticate, requireRole('admin'), reports.dashboard);
router.get('/reports/sales', authenticate, requireRole('admin'), reports.sales);
router.get('/reports/daily-summary', authenticate, requireRole('admin'), reports.dailySummary);
router.post('/reports/dashboard/reset', authenticate, requireRole('admin'), reports.resetDashboard);

router.get('/expenses', authenticate, requireRole('admin'), expenses.list);
router.post('/expenses', authenticate, requireRole('admin'), expenses.create);
router.put('/expenses/:id', authenticate, requireRole('admin'), expenses.update);
router.delete('/expenses/:id', authenticate, requireRole('admin'), expenses.remove);

router.get('/settings', authenticate, settings.getAll);
router.put('/settings', authenticate, requireRole('admin'), settings.update);

router.get('/srb/config', authenticate, requireRole('admin'), srb.getConfig);
router.put('/srb/config', authenticate, requireRole('admin'), srb.updateConfig);
router.post('/srb/test-connection', authenticate, requireRole('admin'), srb.testConnection);
router.get(
  '/srb/submissions/:orderId',
  authenticate,
  requireRole('admin', 'cashier'),
  srb.getSubmission
);

router.get('/printers', authenticate, printers.list);
router.post('/printers', authenticate, requireRole('admin', 'cashier'), printers.create);
router.put('/printers/:id', authenticate, requireRole('admin', 'cashier'), printers.update);
router.delete('/printers/:id', authenticate, requireRole('admin'), printers.remove);
router.get('/printers/:id/test', authenticate, requireRole('admin', 'cashier'), printers.testPayload);
router.get('/printers-test', authenticate, requireRole('admin', 'cashier'), printers.testPayload);
router.put('/printers-config', authenticate, requireRole('admin', 'cashier'), printers.saveConfig);
router.get('/printers-config', authenticate, requireRole('admin', 'cashier'), printers.getConfig);

// Public digital menu (no auth)
router.get('/digital-menu/t/:tableNumber', digitalMenu.publicGetByTable);
router.post('/digital-menu/orders', digitalMenu.publicPlaceOrder);
router.post('/digital-menu/service-requests', digitalMenu.publicServiceRequest);
router.post('/digital-menu/rewards', digitalMenu.publicJoinRewards);
router.get('/digital-menu/rewards/lookup', digitalMenu.publicLookupRewards);
router.get('/digital-menu/rewards/history', digitalMenu.publicRewardsHistory);

// Cashier inbox for digital orders / waiter / bill
router.get(
  '/digital-menu/inbox',
  authenticate,
  requireRole('admin', 'cashier'),
  digitalMenu.inbox
);
router.post(
  '/digital-menu/inbox/seen',
  authenticate,
  requireRole('admin', 'cashier'),
  digitalMenu.markInboxSeen
);
router.get(
  '/digital-menu/orders/:id',
  authenticate,
  requireRole('admin', 'cashier'),
  digitalMenu.getDigitalOrder
);
router.get(
  '/pos/digital-orders/new',
  authenticate,
  requireRole('admin', 'cashier'),
  digitalMenu.inbox
);

// Ingredient inventory (admin)
router.get('/ingredients', authenticate, requireRole('admin'), ingredients.list);
router.get('/ingredients/summary', authenticate, requireRole('admin'), ingredients.summary);
router.get('/ingredients/movements', authenticate, requireRole('admin'), ingredients.movements);
router.get('/ingredients/reports/:type', authenticate, requireRole('admin'), ingredients.reports);
router.get('/ingredients/:id', authenticate, requireRole('admin'), ingredients.getOne);
router.post('/ingredients', authenticate, requireRole('admin'), ingredients.create);
router.put('/ingredients/:id', authenticate, requireRole('admin'), ingredients.update);
router.delete('/ingredients/:id', authenticate, requireRole('admin'), ingredients.remove);
router.post('/ingredients/:id/stock-in', authenticate, requireRole('admin'), ingredients.stockIn);
router.post('/ingredients/:id/stock-out', authenticate, requireRole('admin'), ingredients.stockOut);

// Suppliers (admin)
router.get('/suppliers', authenticate, requireRole('admin'), suppliers.list);
router.get('/suppliers/:id', authenticate, requireRole('admin'), suppliers.getOne);
router.post('/suppliers', authenticate, requireRole('admin'), suppliers.create);
router.put('/suppliers/:id', authenticate, requireRole('admin'), suppliers.update);
router.post('/suppliers/:id/deactivate', authenticate, requireRole('admin'), suppliers.deactivate);
router.delete('/suppliers/:id', authenticate, requireRole('admin'), suppliers.deactivate);

// Purchases / POs (admin)
router.get('/purchases', authenticate, requireRole('admin'), purchases.list);
router.get('/purchases/next-po-number', authenticate, requireRole('admin'), purchases.getNextPoNumber);
router.get('/purchases/:id', authenticate, requireRole('admin'), purchases.getOne);
router.post('/purchases', authenticate, requireRole('admin'), purchases.create);
router.put('/purchases/:id', authenticate, requireRole('admin'), purchases.update);
router.post('/purchases/:id/send', authenticate, requireRole('admin'), purchases.send);
router.post('/purchases/:id/receive', authenticate, requireRole('admin'), purchases.receive);
router.post('/purchases/:id/cancel', authenticate, requireRole('admin'), purchases.cancel);

// Recipes (admin)
router.get('/recipes', authenticate, requireRole('admin'), recipes.list);
router.get('/recipes/summary', authenticate, requireRole('admin'), recipes.summary);
router.get(
  '/recipes/available-menu-items',
  authenticate,
  requireRole('admin'),
  recipes.availableMenuItems
);
router.get('/recipes/:id', authenticate, requireRole('admin'), recipes.getOne);
router.post('/recipes', authenticate, requireRole('admin'), recipes.create);
router.put('/recipes/:id', authenticate, requireRole('admin'), recipes.update);
router.delete('/recipes/:id', authenticate, requireRole('admin'), recipes.remove);

// Dining tables (admin)
router.get('/tables', authenticate, requireRole('admin'), tables.list);
router.post('/tables', authenticate, requireRole('admin'), tables.create);
router.get(
  '/tables/:tableNumber/active-order',
  authenticate,
  requireRole('admin', 'cashier'),
  tables.activeDigitalOrder
);
router.get('/tables/:tableNumber', authenticate, requireRole('admin'), tables.getOne);

// Rewards
router.get('/rewards/summary', authenticate, requireRole('admin'), rewards.summary);
router.get('/rewards/customers', authenticate, requireRole('admin'), rewards.customers);
router.get('/rewards/transactions', authenticate, requireRole('admin'), rewards.transactions);
router.get('/rewards/lookup', authenticate, requireRole('admin', 'cashier'), rewards.lookup);
router.post('/rewards/adjust', authenticate, requireRole('admin'), rewards.adjust);
router.get('/rewards/offers', authenticate, requireRole('admin', 'cashier'), rewardOffers.list);
router.post('/rewards/offers', authenticate, requireRole('admin'), rewardOffers.create);
router.put('/rewards/offers/:id', authenticate, requireRole('admin'), rewardOffers.update);
router.delete('/rewards/offers/:id', authenticate, requireRole('admin'), rewardOffers.remove);
// Public active offers for digital menu
router.get('/digital-menu/reward-offers', async (req, res, next) => {
  req.query.active = 'true';
  return rewardOffers.list(req, res, next);
});

// Build estimated recipes from menu (admin)
router.post(
  '/inventory/build-recipes',
  authenticate,
  requireRole('admin'),
  inventoryBuild.buildRecipesFromMenu
);

module.exports = router;
