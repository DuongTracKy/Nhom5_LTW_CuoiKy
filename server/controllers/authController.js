const { getJwtSecret } = require('../config/db');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const User = require('../models/User');

function signUserToken(user) {
  const id = String(user._id || user.id);
  return jwt.sign({ id, role: user.role }, getJwtSecret(), { expiresIn: '1d' });
}

function serializeUser(user) {
  const id = String(user._id || user.id);
  return {
    id,
    _id: id,
    name: user.name,
    email: user.email,
    role: user.role,
  };
}

function safeEqualText(a, b) {
  const bufA = Buffer.from(String(a));
  const bufB = Buffer.from(String(b));
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

async function checkHasAdmin() {
  const existing = await User.exists({ role: 'admin' });
  return Boolean(existing);
}

const register = async (req, res, next) => {
  try {
    const { name, email, password } = req.body;

    if ([name, email, password].some((v) => typeof v !== 'string' || !v.trim())) {
      return res.status(400).json({ message: 'Vui lòng nhập đủ tên, email và mật khẩu' });
    }

    const normalizedName = name.trim();
    const normalizedEmail = email.trim().toLowerCase();

    if (!/^\S+@\S+\.\S+$/.test(normalizedEmail)) {
      return res.status(400).json({ message: 'Email không hợp lệ' });
    }
    if (password.length < 6) {
      return res.status(400).json({ message: 'Mật khẩu tối thiểu 6 ký tự' });
    }

    const existing = await User.findOne({ email: normalizedEmail });
    if (existing) {
      return res.status(400).json({ message: 'Email đã được sử dụng' });
    }

    const created = await User.create({
      name: normalizedName,
      email: normalizedEmail,
      password,
      role: 'user',
    });

    const user = serializeUser(created);
    const token = signUserToken(user);
    res.status(201).json({ message: 'Đăng ký thành công', token, user });
  } catch (err) {
    if (err.name === 'ValidationError') {
      return res.status(400).json({ message: Object.values(err.errors)[0].message });
    }
    if (err.code === 11000) {
      return res.status(400).json({ message: 'Email đã được sử dụng' });
    }
    next(err);
  }
};

const login = async (req, res, next) => {
  try {
    const { email, password } = req.body;

    if (typeof email !== 'string' || typeof password !== 'string' || !email || !password) {
      return res.status(400).json({ message: 'Vui lòng nhập email và mật khẩu' });
    }

    const normalizedEmail = email.trim().toLowerCase();

    const userDoc = await User.findOne({ email: normalizedEmail }).select('+password');

    if (!userDoc || !(await userDoc.comparePassword(password))) {
      return res.status(401).json({ message: 'Email hoặc mật khẩu không đúng' });
    }

    const user = serializeUser(userDoc);
    const token = signUserToken(user);

    res.status(200).json({ token, user });
  } catch (err) {
    next(err);
  }
};

const getMe = async (req, res) => {
  res.status(200).json(serializeUser(req.user));
};

const logout = async (req, res) => {
  res.status(200).json({ message: 'Đăng xuất thành công' });
};

const getAdminStatus = async (req, res, next) => {
  try {
    const hasAdmin = await checkHasAdmin();
    res.status(200).json({
      hasAdmin,
      requiresPasscode: Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim()),
    });
  } catch (err) {
    next(err);
  }
};

const setupFirstAdmin = async (req, res, next) => {
  try {
    const hasAdmin = await checkHasAdmin();
    if (hasAdmin) {
      return res.status(403).json({ message: 'Tài khoản quản trị đã được thiết lập trước đó' });
    }

    const configuredPasscode = process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim();
    if (!configuredPasscode) {
      return res.status(403).json({ message: 'Chưa bật thiết lập quản trị viên' });
    }
    const { passcode } = req.body;
    if (typeof passcode !== 'string' || !safeEqualText(passcode.trim(), configuredPasscode)) {
      return res.status(403).json({ message: 'Mã xác thực quản trị không đúng' });
    }

    const { name, email, password } = req.body;
    if ([name, email, password].some((v) => typeof v !== 'string' || !v.trim())) {
      return res.status(400).json({ message: 'Vui lòng nhập đủ tên, email và mật khẩu' });
    }

    const normalizedName = name.trim();
    const normalizedEmail = email.trim().toLowerCase();

    if (!/^\S+@\S+\.\S+$/.test(normalizedEmail)) {
      return res.status(400).json({ message: 'Email không hợp lệ' });
    }
    if (password.length < 6) {
      return res.status(400).json({ message: 'Mật khẩu tối thiểu 6 ký tự' });
    }

    const existing = await User.findOne({ email: normalizedEmail });
    if (existing) {
      return res.status(400).json({ message: 'Email đã được sử dụng' });
    }

    const created = await User.create({
      name: normalizedName,
      email: normalizedEmail,
      password,
      role: 'admin',
      initialAdmin: true,
    });
    const user = serializeUser(created);
    const token = signUserToken(user);
    res.status(201).json({ message: 'Thiết lập quản trị viên thành công', token, user });
  } catch (err) {
    if (err.code === 11000) return res.status(409).json({ message: 'Email hoặc quản trị viên đã tồn tại' });
    next(err);
  }
};

module.exports = {
  register,
  login,
  getMe,
  logout,
  getAdminStatus,
  setupFirstAdmin,
};
