const { Router } = require('express');
const admin = require('../controllers/adminController');
const authenticate = require('../middleware/authenticate');
const authorize = require('../middleware/authorize');
const { ROLES } = require('../models/userModel');

const router = Router();

// Only authenticated admins get past this point.
router.use(authenticate, authorize(ROLES.ADMIN));

router.get('/stats', admin.stats);
router.get('/activity', admin.activity);
router.get('/users', admin.listUsers);
router.patch('/users/:id/role', admin.changeRole);
router.delete('/users/:id', admin.deleteUser);

module.exports = router;
