const express = require('express');
const router = express.Router();
const {
  register,
  login,
  getMe,
  logout,
  getAdminStatus,
  setupFirstAdmin,
} = require('../controllers/authController');
const { verifyToken } = require('../middleware/authMiddleware');

router.post('/register', register);
router.post('/login', login);
router.get('/me', verifyToken, getMe);
router.post('/logout', logout);
router.get('/admin-status', getAdminStatus);
router.post('/admin-setup', setupFirstAdmin);

module.exports = router;
