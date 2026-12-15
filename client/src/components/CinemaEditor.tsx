import { useState, type FormEvent } from 'react';
import { useCatalog } from '../context/CatalogContext';

const blank = { id: '', name: '', address: '', city: '', rooms: 0 };

export default function CinemaEditor() {
  const { cinemas, saveCinema } = useCatalog();
  const [draft, setDraft] = useState(blank);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    try {
      await saveCinema(draft);
      setMessage('Đã lưu thông tin rạp.');
      setDraft(blank);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Không thể lưu rạp.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <details className="admin-panel">
      <summary>Quản lý rạp ({cinemas.length})</summary>
      <form onSubmit={submit}>
        <div className="admin-form-grid">
          <label className="form-label">Chọn rạp cần sửa
            <select value={draft.id} onChange={e => {
              setMessage('');
              setDraft(cinemas.find(c => c.id === e.target.value) ?? blank);
            }}>
              <option value="">Thêm rạp mới</option>
              {cinemas.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
          <label className="form-label">Tên rạp
            <input required value={draft.name} onChange={e => setDraft({ ...draft, name: e.target.value })} />
          </label>
          <label className="form-label">Thành phố
            <input required value={draft.city} onChange={e => setDraft({ ...draft, city: e.target.value })} />
          </label>
          <label className="form-label">Địa chỉ
            <input required value={draft.address} onChange={e => setDraft({ ...draft, address: e.target.value })} />
          </label>
        </div>
        <button className="btn btn-primary" disabled={saving}>Lưu rạp</button>
        <p role="status">{message}</p>
      </form>
    </details>
  );
}
