const express = require('express');
const { authenticate, requireRole } = require('../middleware/auth');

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
const notifications = require('../controllers/notificationsController');
const srb = require('../controllers/srbController');

const router = express.Router();

router.get('/health', (req, res) => {
  res.json({ success: true, message: 'Mocca POS API is running', time: new Date().toISOString() });
});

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
router.get('/orders/:id', authenticate, orders.getOne);
router.post('/orders', authenticate, requireRole('admin', 'cashier'), orders.create);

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

router.get(
  '/notifications/email-status',
  authenticate,
  requireRole('admin', 'cashier'),
  notifications.status
);
router.post(
  '/notifications/test-email',
  authenticate,
  requireRole('admin', 'cashier'),
  notifications.testEmail
);
router.post(
  '/notifications/mark-sent',
  authenticate,
  requireRole('admin', 'cashier'),
  notifications.markSent
);

router.get('/printers', authenticate, printers.list);
router.post('/printers', authenticate, requireRole('admin', 'cashier'), printers.create);
router.put('/printers/:id', authenticate, requireRole('admin', 'cashier'), printers.update);
router.delete('/printers/:id', authenticate, requireRole('admin'), printers.remove);
router.get('/printers/:id/test', authenticate, requireRole('admin', 'cashier'), printers.testPayload);
router.get('/printers-test', authenticate, requireRole('admin', 'cashier'), printers.testPayload);
router.put('/printers-config', authenticate, requireRole('admin', 'cashier'), printers.saveConfig);
router.get('/printers-config', authenticate, requireRole('admin', 'cashier'), printers.getConfig);

module.exports = router;
