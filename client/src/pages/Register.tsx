import { useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { isValidEmail } from '../utils/booking';

export default function Register() {
  const { register } = useApp();
  const navigate = useNavigate();
  const { state } = useLocation();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (name.trim().length < 2) return setError('Họ và tên phải có ít nhất 2 ký tự.');
    if (!isValidEmail(email)) return setError('Địa chỉ email không hợp lệ.');
    if (password.length < 6) return setError('Mật khẩu cần có từ 6 ký tự.');
    if (password !== confirm) return setError('Hai mật khẩu không trùng khớp.');

    try {
      setLoading(true);
      setError('');
      await register(name, email, password);
      navigate(state?.from || '/', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Đăng ký thất bại.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="container auth-container">
      <div className="auth-side">
        <span className="eyebrow">THAM GIA CGV</span>
        <h1>Tạo tài khoản <em>thành viên</em></h1>
        <p>Đăng ký để khám phá phim, chọn suất chiếu và đặt vé nhanh chóng.</p>
        <div className="auth-decor">🎬</div>
      </div>
      <div className="auth-card">
        <h2>Đăng ký</h2>
        <p>Tạo tài khoản mới để bắt đầu đặt vé xem phim.</p>
        <form onSubmit={submit} noValidate>
          <label className="form-label">
            Họ và tên
            <input
              value={name}
              onChange={e => { setName(e.target.value); setError(''); }}
              placeholder="Nguyễn Văn A"
            />
          </label>
          <label className="form-label">
            Email
            <input
              type="email"
              value={email}
              onChange={e => { setEmail(e.target.value); setError(''); }}
              placeholder="ban@example.com"
            />
          </label>
          <label className="form-label">
            Mật khẩu
            <input
              type="password"
              value={password}
              onChange={e => { setPassword(e.target.value); setError(''); }}
              placeholder="Ít nhất 6 ký tự"
            />
          </label>
          <label className="form-label">
            Nhập lại mật khẩu
            <input
              type="password"
              value={confirm}
              onChange={e => { setConfirm(e.target.value); setError(''); }}
              placeholder="Nhập lại mật khẩu"
            />
          </label>
          {error && <p className="form-error" role="alert">{error}</p>}
          <button className="btn btn-primary btn-large btn-full" type="submit" disabled={loading}>
            {loading ? 'Đang xử lý...' : 'Đăng ký →'}
          </button>
        </form>
        <p>Đã có tài khoản? <Link to="/dang-nhap" state={state}>Đăng nhập</Link></p>
      </div>
    </div>
  );
}
