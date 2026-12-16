import { useState } from 'react';
import type { FormEvent } from 'react';
import CinemaEditor from '../../components/CinemaEditor';
import type { Room } from '../../types/index';
import AdminNav from '../../components/AdminNav';
import { useCatalog } from '../../context/CatalogContext';

const ROW_LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

export default function ManageRooms() {
  const [cinemaId, setCinemaId] = useState('');
  const { cinemas, rooms, createRoom, updateRoom, deleteRoom } = useCatalog();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [capacity, setCapacity] = useState('');
  const [rows, setRows] = useState('6');
  const [cols, setCols] = useState('10');
  const [vipRows, setVipRows] = useState<number[]>([4, 5]);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const rowCount = Math.min(26, Math.max(1, Number(rows) || 1));

  function startEdit(room: Room) {
    setEditingId(room.id);
    setCinemaId(room.cinemaId || '');
    setName(room.name);
    setCapacity(room.capacity != null && room.capacity < room.rows * room.cols ? String(room.capacity) : '');
    setRows(String(room.rows));
    setCols(String(room.cols));
    setVipRows(room.vipRows);
    setError('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function reset() {
    setEditingId(null);
    setCinemaId('');
    setName('');
    setCapacity('');
    setRows('6');
    setCols('10');
    setVipRows([4, 5]);
    setError('');
  }

  function toggleVipRow(index: number) {
    setVipRows(prev =>
      prev.includes(index) ? prev.filter(r => r !== index) : [...prev, index].sort((a, b) => a - b)
    );
  }

  function handleRowsChange(value: string) {
    setRows(value);
    const nextRows = Math.min(26, Math.max(1, Number(value) || 1));
    setVipRows(prev => prev.filter(r => r < nextRows));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsedRows = Number(rows);
    const parsedCols = Number(cols);
    if (!cinemaId) return setError('Vui lòng chọn rạp.');
    if (!name.trim()) return setError('Vui lòng nhập tên phòng.');
    if (!Number.isInteger(parsedRows) || parsedRows < 1 || parsedRows > 26) {
      return setError('Số hàng phải là số nguyên từ 1 đến 26.');
    }
    if (!Number.isInteger(parsedCols) || parsedCols < 1 || parsedCols > 30) {
      return setError('Số ghế mỗi hàng phải là số nguyên từ 1 đến 30.');
    }

    const count = capacity === '' ? parsedRows * parsedCols : Number(capacity);
    if (!Number.isInteger(count) || count <= (parsedRows - 1) * parsedCols || count > parsedRows * parsedCols) {
      return setError('Sức chứa phải khớp số hàng và số ghế mỗi hàng.');
    }
    const payload = {
      capacity: count,
      cinemaId,
      name: name.trim(),
      rows: parsedRows,
      cols: parsedCols,
      vipRows: vipRows.filter(r => r >= 0 && r < parsedRows),
    };

    try {
      setSaving(true);
      setError('');
      if (editingId) {
        await updateRoom(editingId, payload);
      } else {
        await createRoom(payload);
      }
      reset();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể lưu phòng chiếu.');
    } finally {
      setSaving(false);
    }
  }

  async function confirmDelete(id: string) {
    try {
      setDeletingId(id);
      setError('');
      await deleteRoom(id);
      setConfirmDeleteId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể xóa phòng chiếu.');
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="container page-section">
      <div className="page-title">
        <p className="eyebrow">QUẢN TRỊ HỆ THỐNG</p>
        <h1>Quản lý phòng chiếu</h1>
        <p>Cấu hình ma trận hàng ghế, số ghế mỗi hàng và các hàng VIP cho từng phòng.</p>
      </div>
      <AdminNav />
      <CinemaEditor />

      <section className="admin-panel">
        <h2>{editingId ? 'Sửa phòng chiếu' : 'Thêm phòng chiếu'}</h2>
        <form onSubmit={submit} noValidate>
          <div className="admin-form-grid">
            <label className="form-label">Rạp chiếu
              <select value={cinemaId} onChange={e => setCinemaId(e.target.value)}>
                <option value="">Chọn rạp</option>
                {cinemas.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </label>
            <label className="form-label">
              Tên phòng
              <input
                value={name}
                onChange={e => { setName(e.target.value); setError(''); }}
                placeholder="Ví dụ: Phòng 4 - Dolby"
              />
            </label>
            <label className="form-label">
              Số ghế (để trống nếu đầy hàng)
              <input type="number" min="1" max="780" value={capacity}
                placeholder={String(Number(rows) * Number(cols))}
                onChange={e => {
                  const value = e.target.value;
                  setCapacity(value);
                  if (Number(value) > 0 && Number(cols) > 0) {
                    handleRowsChange(String(Math.ceil(Number(value) / Number(cols))));
                  }
                }} />
            </label>
            <label className="form-label">
              Số hàng (1–26)
              <input
                type="number"
                min="1"
                max="26"
                value={rows}
                onChange={e => handleRowsChange(e.target.value)}
              />
            </label>
            <label className="form-label">
              Số ghế mỗi hàng (1–30)
              <input
                type="number"
                min="1"
                max="30"
                value={cols}
                onChange={e => setCols(e.target.value)}
              />
            </label>
          </div>

          <div className="form-label">
            <span>Chọn hàng ghế VIP (tính từ hàng A)</span>
            <div className="vip-row-picker">
              {ROW_LETTERS.slice(0, rowCount).map((letter, idx) => {
                const active = vipRows.includes(idx);
                return (
                  <button
                    key={letter}
                    type="button"
                    className={`vip-row-chip ${active ? 'active' : ''}`}
                    onClick={() => toggleVipRow(idx)}
                  >
                    Hàng {letter}
                  </button>
                );
              })}
            </div>
          </div>

          {error && <p className="form-error" role="alert">{error}</p>}
          <div className="admin-actions">
            <button className="btn btn-primary" disabled={saving}>
              {saving ? 'Đang lưu...' : editingId ? 'Lưu phòng' : 'Thêm phòng'}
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
        <h2>Danh sách phòng ({rooms.length})</h2>
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Rạp</th><th>Phòng</th>
                <th>Ma trận</th>
                <th>Tổng ghế</th>
                <th>Hàng VIP</th>
                <th>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {rooms.map(room => (
                <tr key={room.id}>
                  <td>{cinemas.find(c => c.id === room.cinemaId)?.name || 'Chưa gán rạp'}</td>
                  <td><strong>{room.name}</strong></td>
                  <td>{room.rows} hàng × {room.cols} ghế</td>
                  <td>{room.capacity ?? room.rows * room.cols} ghế</td>
                  <td>
                    {room.vipRows.length
                      ? room.vipRows.map(idx => ROW_LETTERS[idx] || idx).join(', ')
                      : 'Không có'}
                  </td>
                  <td>
                    {confirmDeleteId === room.id ? (
                      <div className="admin-actions">
                        <button
                          className="btn btn-small btn-outline admin-danger"
                          disabled={deletingId === room.id}
                          onClick={() => void confirmDelete(room.id)}
                        >
                          {deletingId === room.id ? 'Đang xóa...' : 'Xác nhận xóa'}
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
                          onClick={() => startEdit(room)}
                        >
                          Sửa
                        </button>
                        <button
                          className="btn btn-small btn-outline admin-danger"
                          onClick={() => { setError(''); setConfirmDeleteId(room.id); }}
                        >
                          Xóa
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
