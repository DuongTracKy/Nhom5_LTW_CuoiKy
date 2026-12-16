import type { FormEvent } from 'react';
import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { isValidEmail } from '../utils/booking';

export default function Login() {
  const { user, login, adminStatus, setupAdmin } = useApp();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const [showAdminSetup, setShowAdminSetup] = useState(false);
  const [adminName, setAdminName] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [adminPasscode, setAdminPasscode] = useState('');
  const [adminError, setAdminError] = useState('');
  const [adminLoading, setAdminLoading] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isValidEmail(email)) return setError('Email chưa đúng định dạng.');
    if (password.length < 6) return setError('Mật khẩu phải từ 6 ký tự trở lên.');

    try {
      setLoading(true);
      setError('');
      const signedIn = await login(email, password);
      const target = location.state?.from || (signedIn.role === 'admin' ? '/admin' : '/');
      navigate(target, { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Đăng nhập thất bại.');
    } finally {
      setLoading(false);
    }
  }

  async function handleAdminSetup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (adminName.trim().length < 2) return setAdminError('Họ tên phải có ít nhất 2 ký tự.');
    if (!isValidEmail(adminEmail)) return setAdminError('Email quản trị không hợp lệ.');
    if (adminPassword.length < 6) return setAdminError('Mật khẩu phải từ 6 ký tự trở lên.');

    try {
      setAdminLoading(true);
      setAdminError('');
      await setupAdmin({
        name: adminName,
        email: adminEmail,
        password: adminPassword,
        passcode: adminPasscode || undefined,
      });
      navigate('/admin', { replace: true });
    } catch (err) {
      setAdminError(err instanceof Error ? err.message : 'Thiết lập Admin thất bại.');
    } finally {
      setAdminLoading(false);
    }
  }

  if (user) {
    return (
      <div className="container page-section">
        <div className="status-panel">
          <h2>Bạn đã đăng nhập</h2>
          <p>Xin chào, {user.name}!</p>
          <div className="admin-actions">
            {user.role === 'admin' && (
              <Link to="/admin" className="btn btn-primary">Vào trang quản trị</Link>
            )}
            <Link to="/ve-cua-toi" className="btn btn-outline">Xem vé của tôi</Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="container auth-container">
      <div className="auth-side">
        <span className="eyebrow">WELCOME BACK</span>
        <h1>Chào mừng bạn đến với <em>CGV!</em></h1>
        <p>Khám phá phim, lựa chọn ghế và lưu lại những tấm vé xem phim của riêng mình.</p>
        <div className="auth-decor">🎟️</div>
      </div>
      <div className="auth-card">
        <div className="brand auth-brand">CGV<span className="brand-flower">✳</span></div>
        <h2>Đăng nhập</h2>
        <p>Đăng nhập bằng tài khoản của bạn để đặt vé hoặc quản lý rạp.</p>
        <form onSubmit={handleSubmit} noValidate>
          <label className="form-label">
            Email
            <input
              type="email"
              value={email}
              onChange={event => { setEmail(event.target.value); setError(''); }}
              placeholder="ban@example.com"
            />
          </label>
          <label className="form-label">
            Mật khẩu
            <input
              type="password"
              value={password}
              onChange={event => { setPassword(event.target.value); setError(''); }}
              placeholder="Ít nhất 6 ký tự"
            />
          </label>
          {error && <p className="form-error" role="alert">{error}</p>}
          <button type="submit" className="btn btn-primary btn-large btn-full" disabled={loading}>
            {loading ? 'Đang xử lý...' : 'Đăng nhập →'}
          </button>
        </form>
        <p className="auth-disclaimer">
          Chưa có tài khoản? <Link to="/dang-ky" state={location.state}>Đăng ký ngay</Link>.
        </p>

        {adminStatus?.requiresPasscode && !adminStatus.hasAdmin && (
          <div className="admin-claim-box">
            <button
              type="button"
              className="inline-button"
              onClick={() => setShowAdminSetup(prev => !prev)}
            >
              {showAdminSetup ? 'Ẩn thiết lập Admin đầu tiên' : 'Chưa có tài khoản Admin? Thiết lập quản trị viên đầu tiên'}
            </button>
            {showAdminSetup && (
              <form onSubmit={handleAdminSetup} noValidate className="admin-claim-form">
                <label className="form-label">
                  Tên quản trị viên
                  <input
                    value={adminName}
                    onChange={e => { setAdminName(e.target.value); setAdminError(''); }}
                    placeholder="Quản trị viên rạp"
                  />
                </label>
                <label className="form-label">
                  Email quản trị
                  <input
                    type="email"
                    value={adminEmail}
                    onChange={e => { setAdminEmail(e.target.value); setAdminError(''); }}
                    placeholder="admin@rapchieuphim.vn"
                  />
                </label>
                <label className="form-label">
                  Mật khẩu quản trị
                  <input
                    type="password"
                    value={adminPassword}
                    onChange={e => { setAdminPassword(e.target.value); setAdminError(''); }}
                    placeholder="Ít nhất 6 ký tự"
                  />
                </label>
                {adminStatus.requiresPasscode && (
                  <label className="form-label">
                    Mã xác thực hệ thống (ADMIN_PASSCODE)
                    <input
                      type="password"
                      value={adminPasscode}
                      onChange={e => { setAdminPasscode(e.target.value); setAdminError(''); }}
                      placeholder="Nhập mã xác thực"
                    />
                  </label>
                )}
                {adminError && <p className="form-error" role="alert">{adminError}</p>}
                <button type="submit" className="btn btn-dark btn-full" disabled={adminLoading}>
                  {adminLoading ? 'Đang tạo...' : 'Tạo tài khoản Admin'}
                </button>
              </form>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
