import { useEffect, useState } from 'react';
import AdminNav from '../../components/AdminNav';
import { ErrorMessage, Loading } from '../../components/Status';
import { useCatalog } from '../../context/CatalogContext';
import * as bookingService from '../../services/bookingService';
import type { Booking, PopulatedShowtime, RevenueStats } from '../../types/index';
import { cinemaDate } from '../../utils/cinemaTime';
import { formatPrice } from '../../utils/booking';

export default function Dashboard() {
  const { movies, cinemas, rooms, showtimes } = useCatalog();
  const [page, setPage] = useState(1);
  const [hasNext, setHasNext] = useState(false);
  const [stats, setStats] = useState<RevenueStats | null>(null);
  const [recentBookings, setRecentBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function loadDashboard() {
    try {
      setLoading(true);
      setError('');
      const [statsData, bookingsData] = await Promise.all([
        bookingService.getRevenueStats(),
        bookingService.getBookingsPage(page),
      ]);
      setStats(statsData);
      setRecentBookings(bookingsData.items);
      setHasNext(bookingsData.hasNext);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tải thống kê doanh thu.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadDashboard();
  }, [page]);

  return (
    <div className="container page-section">
      <div className="page-title">
        <p className="eyebrow">QUẢN TRỊ HỆ THỐNG</p>
        <h1>Tổng quan hoạt động</h1>
        <p>Thống kê doanh thu, vé đã bán và lịch chiếu trực tiếp từ máy chủ.</p>
      </div>
      <AdminNav />

      {loading ? (
        <Loading />
      ) : error ? (
        <ErrorMessage message={error} onRetry={() => void loadDashboard()} />
      ) : (
        <>
          <div className="admin-stats">
            <article><span>🎬 Số phim (catalog)</span><strong>{movies.length}</strong></article>
            <article><span>🏢 Cụm rạp</span><strong>{cinemas.length}</strong></article>
            <article><span>🚪 Phòng chiếu</span><strong>{rooms.length}</strong></article>
            <article><span>🕒 Suất chiếu</span><strong>{showtimes.length}</strong></article>
            <article><span>🎟 Vé đã bán</span><strong>{stats?.totalTickets ?? 0}</strong></article>
            <article>
              <span>💰 Doanh thu mô phỏng</span>
              <strong className="admin-money">{formatPrice(stats?.totalRevenue ?? 0)}</strong>
            </article>
          </div>

          {!!stats?.revenueByDate.length && (
            <details className="admin-panel">
              <summary>Doanh thu theo ngày (giờ Việt Nam)</summary>
              <table className="admin-table">
                <thead><tr><th>Ngày</th><th>Vé</th><th>Doanh thu</th></tr></thead>
                <tbody>{stats.revenueByDate.map(day => (
                  <tr key={day.date}><td>{day.date.split('-').reverse().join('/')}</td>
                    <td>{day.tickets}</td><td>{formatPrice(day.revenue)}</td></tr>
                ))}</tbody>
              </table>
            </details>
          )}
          <section className="admin-panel">
            <h2>Doanh thu theo phim</h2>
            {!stats?.revenueByMovie.length ? (
              <p>Chưa có vé được xác nhận.</p>
            ) : (
              <div className="admin-table-wrap">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>Phim</th>
                      <th>Số vé</th>
                      <th>Doanh thu</th>
                    </tr>
                  </thead>
                  <tbody>
                    {stats.revenueByMovie.map(item => {
                      const movieTitle =
                        movies.find(m => m.id === item.movieId)?.title || `Phim #${item.movieId}`;
                      return (
                        <tr key={item.movieId}>
                          <td><strong>{movieTitle}</strong></td>
                          <td>{item.tickets} vé</td>
                          <td><strong>{formatPrice(item.revenue)}</strong></td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="admin-panel">
            <h2>Đơn đặt vé gần đây ({recentBookings.length})</h2>
            {recentBookings.length === 0 ? (
              <p>Chưa có lượt đặt vé nào.</p>
            ) : (
              <div className="admin-table-wrap">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>Mã vé</th>
                      <th>Khách hàng</th>
                      <th>Phim</th>
                      <th>Rạp</th>
                      <th>Ngày chiếu</th>
                      <th>Ghế</th>
                      <th>Trạng thái</th>
                      <th>Tổng tiền</th>
                    </tr>
                  </thead>
                  <tbody>
                    {recentBookings.map(booking => {
                      const st =
                        booking.showtimeId && typeof booking.showtimeId === 'object'
                          ? (booking.showtimeId as PopulatedShowtime)
                          : null;
                      const movieTitle = st
                        ? movies.find(m => m.id === st.movieId)?.title || `Phim #${st.movieId}`
                        : 'Không rõ';
                      const room = typeof st?.roomId === 'object' ? st.roomId : null;
                      const cinema = booking.snapshot?.cinemaName ?? cinemas.find(c => c.id === room?.cinemaId)?.name;
                      const date = booking.snapshot?.startTime ?? st?.startTime;
                      const customerName =
                        booking.user?.name ||
                        (booking.userId && typeof booking.userId === 'object'
                          ? booking.userId.name
                          : 'Thành viên');
                      return (
                        <tr key={booking.id}>
                          <td><code>{booking.id.slice(-8).toUpperCase()}</code></td>
                          <td>{customerName}</td>
                          <td>{booking.snapshot?.movieTitle ?? movieTitle}</td>
                          <td>{cinema ?? '—'}</td>
                          <td>{date ? cinemaDate(date).split('-').reverse().join('/') : '—'}</td>
                          <td>{booking.seats.join(', ')}</td>
                          <td>
                            <span
                              className={`ticket-status-badge ${booking.status === 'cancelled' ? 'ticket-status-cancelled' : ''}`}
                            >
                              {booking.status === 'cancelled' ? 'Đã hủy' : 'Đã xác nhận'}
                            </span>
                          </td>
                          <td><strong>{formatPrice(booking.totalPrice)}</strong></td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
            {(page > 1 || hasNext) && <nav className="admin-actions" aria-label="Phân trang đơn vé">
              <button className="btn btn-outline" disabled={page === 1} onClick={() => setPage(page - 1)}>Trang trước</button>
              <span>Trang {page}</span>
              <button className="btn btn-outline" disabled={!hasNext} onClick={() => setPage(page + 1)}>Trang sau</button>
            </nav>}
          </section>
        </>
      )}
    </div>
  );
}
