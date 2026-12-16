import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Loading } from '../components/Status';
import { useApp } from '../context/AppContext';
import { useCatalog } from '../context/CatalogContext';
import * as bookingService from '../services/bookingService';
import type { PopulatedShowtime } from '../types/index';
import { timeZone } from '../utils/cinemaTime';
import { formatPrice } from '../utils/booking';

const CANCEL_LIMIT_MS = 2 * 60 * 60 * 1000;

export default function MyTickets() {
  const { myTickets, ticketsLoading, ticketError, refreshTickets } = useApp();
  const { movies, cinemas } = useCatalog();
  const location = useLocation();
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState('');
  const [actionError, setActionError] = useState('');

  async function handleCancel(bookingId: string) {
    try {
      setCancellingId(bookingId);
      setActionError('');
      setActionMessage('');
      await bookingService.cancelBooking(bookingId);
      await refreshTickets();
      setConfirmId(null);
      setActionMessage('Đã hủy vé thành công.');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Không thể hủy vé.');
    } finally {
      setCancellingId(null);
    }
  }

  return (
    <div className="container page-section">
      <div className="page-title">
        <p className="eyebrow">TÀI KHOẢN CỦA BẠN</p>
        <h1>Vé của tôi</h1>
        <p>Quản lý lịch sử vé đã đặt và hủy vé trước giờ chiếu ít nhất 2 tiếng.</p>
      </div>

      {location.state?.justBooked && (
        <p className="success-message">✓ Bạn đã đặt vé thành công!</p>
      )}
      {actionMessage && <p className="success-message">✓ {actionMessage}</p>}
      {actionError && <p className="form-error" role="alert">{actionError}</p>}

      {ticketsLoading ? (
        <Loading />
      ) : ticketError ? (
        <div role="alert">{ticketError} <button onClick={() => void refreshTickets()}>Thử lại</button></div>
      ) : myTickets.length === 0 ? (
        <div className="status-panel">
          <h2>Bạn chưa có vé nào</h2>
          <p>Hãy chọn một bộ phim và trải nghiệm tính năng đặt vé.</p>
          <Link className="btn btn-primary" to="/phim">Chọn phim ngay →</Link>
        </div>
      ) : (
        <div className="tickets-list">
          {myTickets.map(ticket => {
            const st =
              ticket.showtimeId && typeof ticket.showtimeId === 'object'
                ? (ticket.showtimeId as PopulatedShowtime)
                : null;
            const movie = st ? movies.find(m => m.id === st.movieId) : undefined;
            const roomName =
              st && st.roomId && typeof st.roomId === 'object'
                ? st.roomId.name
                : 'Phòng chiếu';
            const snapshot = ticket.snapshot;
            const cinemaId = st?.roomId && typeof st.roomId === 'object' ? st.roomId.cinemaId : undefined;
            const cinema = snapshot?.cinemaName || cinemas.find(c => c.id === cinemaId)?.name;
            const start = snapshot?.startTime || st?.startTime;
            const startMs = st ? new Date(st.startTime).getTime() : 0;
            const canCancel =
              ticket.status === 'paid' && startMs - Date.now() >= CANCEL_LIMIT_MS;

            return (
              <article className="ticket-card" key={ticket.id}>
                <div className="ticket-left">
                  <div className="ticket-header-row">
                    <span className="eyebrow">VÉ XEM PHIM</span>
                    <span
                      className={`ticket-status-badge ${ticket.status === 'cancelled' ? 'ticket-status-cancelled' : ''}`}
                    >
                      {ticket.status === 'cancelled' ? 'Đã hủy' : 'Đã xác nhận'}
                    </span>
                  </div>
                  <h2>{snapshot?.movieTitle || movie?.title || (st ? `Phim #${st.movieId}` : 'Suất chiếu')}</h2>
                  <p>🏢 {cinema || 'Chưa có thông tin rạp'} · {snapshot?.roomName || roomName}</p>
                  <p>Liên hệ: {snapshot?.name} {ticket.phone || 'Chưa có số điện thoại'}</p>
                  <div className="ticket-info">
                    <span>
                      📅{' '}
                      {start
                        ? new Date(start).toLocaleDateString('vi-VN', { timeZone })
                        : 'Chưa có ngày chiếu'}
                    </span>
                    <span>
                      🕒{' '}
                      {start
                        ? new Date(start).toLocaleTimeString('vi-VN', { timeZone,
                            hour: '2-digit',
                            minute: '2-digit',
                            hour12: false,
                          })
                        : '--:--'}
                    </span>
                    <span>💺 {ticket.seats.join(', ')}</span>
                  </div>
                  <p className="ticket-total">
                    Tổng tiền vé: <strong>{formatPrice(ticket.totalPrice)}</strong>
                  </p>

                  {ticket.status === 'paid' && (
                    <div className="ticket-cancel-row">
                      {canCancel ? (
                        confirmId === ticket.id ? (
                          <div className="admin-actions">
                            <span className="muted">Xác nhận hủy vé này?</span>
                            <button
                              type="button"
                              className="btn btn-small btn-outline admin-danger"
                              disabled={cancellingId === ticket.id}
                              onClick={() => void handleCancel(ticket.id)}
                            >
                              {cancellingId === ticket.id ? 'Đang hủy...' : 'Đồng ý hủy'}
                            </button>
                            <button
                              type="button"
                              className="btn btn-small btn-outline"
                              onClick={() => setConfirmId(null)}
                            >
                              Giữ lại
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            className="btn btn-small btn-outline admin-danger"
                            onClick={() => setConfirmId(ticket.id)}
                          >
                            Hủy vé
                          </button>
                        )
                      ) : (
                        <span className="muted">Không thể hủy khi còn dưới 2 tiếng trước giờ chiếu.</span>
                      )}
                    </div>
                  )}
                </div>

                <div className="ticket-right">
                  <small>MÃ VÉ</small>
                  <strong>{ticket.id.slice(-8).toUpperCase()}</strong>
                  <div className="barcode" aria-hidden="true" />
                  <small>
                    {ticket.status === 'cancelled'
                      ? 'Vé đã hủy hiệu lực'
                      : 'Vé mô phỏng • Không dùng tại rạp'}
                  </small>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
