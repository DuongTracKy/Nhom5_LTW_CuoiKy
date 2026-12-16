import { useState } from 'react';
import type { FormEvent } from 'react';
import { cinemaDate, timeZone } from '../../utils/cinemaTime';
import type { Showtime } from '../../types/index';
import AdminNav from '../../components/AdminNav';
import { useCatalog } from '../../context/CatalogContext';
import { formatPrice } from '../../utils/booking';

function today(): string {
  return cinemaDate(new Date());
}

function toDateInput(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? today() : cinemaDate(d);
}

function toTimeInput(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '19:00';
  return d.toLocaleTimeString('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hour12: false });
}

export default function ManageShowtimes() {
  const { movies, cinemas, rooms, showtimes, createShowtime, updateShowtime, deleteShowtime } = useCatalog();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [movieId, setMovieId] = useState('');
  const [cinemaId, setCinemaId] = useState('');
  const [roomId, setRoomId] = useState('');
  const [date, setDate] = useState(today());
  const [time, setTime] = useState('19:00');
  const [price, setPrice] = useState('85000');
  const [vipPrice, setVipPrice] = useState('110000');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const selectedMovieId = movieId || movies[0]?.id || '';
  const availableRooms = rooms.filter(room => cinemaId && room.cinemaId === cinemaId);
  const selectedRoomId = availableRooms.find(r => r.id === roomId)?.id || availableRooms[0]?.id || '';

  function startEdit(item: Showtime) {
    setEditingId(item.id);
    setMovieId(item.movieId);
    setCinemaId(rooms.find(r => r.id === item.roomId)?.cinemaId || '');
    setRoomId(item.roomId);
    setDate(toDateInput(item.startTime));
    setTime(toTimeInput(item.startTime));
    setPrice(String(item.price));
    setVipPrice(String(item.vipPrice));
    setError('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function reset() {
    setEditingId(null);
    setMovieId('');
    setRoomId('');
    setCinemaId('');
    setDate(today());
    setTime('19:00');
    setPrice('85000');
    setVipPrice('110000');
    setError('');
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const movie = movies.find(m => m.id === selectedMovieId);
    const room = availableRooms.find(r => r.id === selectedRoomId);
    if (!movie || !room) {
      return setError('Chưa có phim hoặc phòng chiếu để xếp lịch.');
    }
    if (!date || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) {
      return setError('Ngày hoặc giờ chiếu không hợp lệ.');
    }

    const parsedPrice = Number(price);
    const parsedVipPrice = Number(vipPrice);
    if (!Number.isFinite(parsedPrice) || parsedPrice < 0 || !Number.isFinite(parsedVipPrice) || parsedVipPrice < 0) {
      return setError('Giá vé thường và VIP phải là số không âm.');
    }

    const startTime = new Date(`${date}T${time}:00+07:00`).toISOString();
    const payload = {
      movieId: movie.id,
      roomId: room.id,
      startTime,
      price: parsedPrice,
      vipPrice: parsedVipPrice,
      duration: movie.duration,
    };

    try {
      setSaving(true);
      setError('');
      if (editingId) {
        await updateShowtime(editingId, payload);
      } else {
        await createShowtime(payload);
      }
      reset();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể lưu suất chiếu.');
    } finally {
      setSaving(false);
    }
  }

  async function confirmDelete(id: string) {
    try {
      setDeletingId(id);
      setError('');
      await deleteShowtime(id);
      setConfirmDeleteId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể xóa suất chiếu.');
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="container page-section">
      <div className="page-title">
        <p className="eyebrow">QUẢN TRỊ HỆ THỐNG</p>
        <h1>Quản lý lịch chiếu</h1>
        <p>Xếp suất chiếu theo rạp và phòng, tự động cộng 15 phút dọn phòng và chống trùng lịch.</p>
      </div>
      <AdminNav />

      <section className="admin-panel">
        <h2>{editingId ? 'Sửa suất chiếu' : 'Xếp suất chiếu mới'}</h2>
        <form onSubmit={submit} noValidate>
          <div className="admin-form-grid">
            <label className="form-label">Rạp chiếu
              <select value={cinemaId} onChange={e => { setCinemaId(e.target.value); setRoomId(''); }}>
                <option value="">Chọn rạp</option>
                {cinemas.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </label>
            <label className="form-label">
              Phim
              <select value={selectedMovieId} onChange={e => setMovieId(e.target.value)}>
                {movies.map(movie => (
                  <option key={movie.id} value={movie.id}>
                    {movie.title} ({movie.duration}p)
                  </option>
                ))}
              </select>
            </label>
            <label className="form-label">
              Phòng chiếu
              <select value={selectedRoomId} onChange={e => setRoomId(e.target.value)}>
                {availableRooms.map(room => (
                  <option key={room.id} value={room.id}>
                    {room.name} ({room.rows}×{room.cols})
                  </option>
                ))}
              </select>
            </label>
            <label className="form-label">
              Ngày chiếu
              <input type="date" value={date} onChange={e => setDate(e.target.value)} />
            </label>
            <label className="form-label">
              Giờ bắt đầu
              <input type="time" value={time} onChange={e => setTime(e.target.value)} />
            </label>
            <label className="form-label">
              Giá vé thường (đ)
              <input
                type="number"
                min="0"
                step="1000"
                value={price}
                onChange={e => setPrice(e.target.value)}
              />
            </label>
            <label className="form-label">
              Giá vé VIP (đ)
              <input
                type="number"
                min="0"
                step="1000"
                value={vipPrice}
                onChange={e => setVipPrice(e.target.value)}
              />
            </label>
          </div>
          {error && <p className="form-error" role="alert">{error}</p>}
          <div className="admin-actions">
            <button className="btn btn-primary" disabled={saving}>
              {saving ? 'Đang lưu...' : editingId ? 'Lưu lịch chiếu' : 'Thêm suất chiếu'}
            </button>
            {editingId && (
              <button className="btn btn-outline" type="button" onClick={reset}>
                Hủy
              </button>
            )}
          </div>
        </form>
      </section>

      <section className="admin-panel">
        <h2>Danh sách suất chiếu ({showtimes.length})</h2>
        {showtimes.length === 0 ? (
          <p>Chưa có suất chiếu nào được xếp.</p>
        ) : (
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Phim</th>
                  <th>Phòng</th>
                  <th>Bắt đầu</th>
                  <th>Kết thúc (+15p)</th>
                  <th>Giá thường / VIP</th>
                  <th>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {showtimes.map(item => {
                  const movieTitle =
                    movies.find(m => m.id === item.movieId)?.title || `Phim #${item.movieId}`;
                  const roomName =
                    item.room?.name ||
                    rooms.find(r => r.id === item.roomId)?.name ||
                    'Phòng đã xóa';
                  return (
                    <tr key={item.id}>
                      <td><strong>{movieTitle}</strong></td>
                      <td>{cinemas.find(c => c.id === item.room?.cinemaId)?.name || 'Chưa gán rạp'} · {roomName}</td>
                      <td>
                        {new Date(item.startTime).toLocaleString('vi-VN', { timeZone,
                          day: '2-digit',
                          month: '2-digit',
                          hour: '2-digit',
                          minute: '2-digit',
                          hour12: false,
                        })}
                      </td>
                      <td>
                        {new Date(item.endTime).toLocaleTimeString('vi-VN', { timeZone,
                          hour: '2-digit',
                          minute: '2-digit',
                          hour12: false,
                        })}
                      </td>
                      <td>
                        {formatPrice(item.price)} / <strong>{formatPrice(item.vipPrice)}</strong>
                      </td>
                      <td>
                        {confirmDeleteId === item.id ? (
                          <div className="admin-actions">
                            <button
                              className="btn btn-small btn-outline admin-danger"
                              disabled={deletingId === item.id}
                              onClick={() => void confirmDelete(item.id)}
                            >
                              {deletingId === item.id ? 'Đang xóa...' : 'Xác nhận xóa'}
                            </button>
                            <button
                              className="btn btn-small btn-outline"
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                            >
                              Hủy
                            </button>
                          </div>
                        ) : (
                          <div className="admin-actions">
                            <button
                              className="btn btn-small btn-outline"
                              onClick={() => startEdit(item)}
                            >
                              Sửa
                            </button>
                            <button
                              className="btn btn-small btn-outline admin-danger"
                              onClick={() => { setError(''); setConfirmDeleteId(item.id); }}
                            >
                              Xóa
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
