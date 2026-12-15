import type { FormEvent } from 'react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { MoviePoster } from '../components/MovieCard';
import SeatMap from '../components/SeatMap';
import CountdownTimer from '../components/CountdownTimer';
import { Loading, ErrorMessage } from '../components/Status';
import { useApp } from '../context/AppContext';
import { useCatalog } from '../context/CatalogContext';
import { ApiError } from '../services/api';
import * as bookingService from '../services/bookingService';
import * as movieService from '../services/movieService';
import type { Room, Showtime } from '../types';
import { formatPrice } from '../utils/booking';

function formatShowtimeOption(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

function isVipSeat(seat: string, vipRows: number[]): boolean {
  const rowChar = seat.charAt(0).toUpperCase();
  const rowIndex = rowChar.charCodeAt(0) - 65;
  return vipRows.includes(rowIndex);
}

export default function Booking() {
  const { id } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user, refreshTickets } = useApp();
  const { movies, showtimes, rooms, loading, error, retry } = useCatalog();
  const navigate = useNavigate();

  const movieShowtimes = useMemo(
    () =>
      showtimes
        .filter(st => st.movieId === id && new Date(st.startTime).getTime() > Date.now())
        .sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime()),
    [showtimes, id]
  );

  const queryShowtimeId = searchParams.get('showtimeId') || '';
  const selectedShowtimeId = useMemo(() => {
    if (queryShowtimeId && movieShowtimes.some(st => st.id === queryShowtimeId)) {
      return queryShowtimeId;
    }
    return movieShowtimes[0]?.id || '';
  }, [queryShowtimeId, movieShowtimes]);

  const [detailShowtime, setDetailShowtime] = useState<Showtime | null>(null);
  const [detailRoom, setDetailRoom] = useState<Room | null>(null);
  const [bookedSeats, setBookedSeats] = useState<string[]>([]);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');

  const [seats, setSeats] = useState<string[]>([]);
  const [errorText, setErrorText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [timerKey, setTimerKey] = useState(0);
  const [expired, setExpired] = useState(false);

  const requestId = useRef(0);
  const loadShowtimeDetail = useCallback(async (stId: string, silent = false) => {
    const current = ++requestId.current;
    if (!stId) {
      setDetailShowtime(null);
      setDetailRoom(null);
      setBookedSeats([]);
      return;
    }
    try {
      if (!silent) setDetailLoading(true);
      const detail = await movieService.getShowtimeDetail(stId);
      if (requestId.current !== current) return;
      setDetailError('');
      setSeats(prev => prev.filter(seat => !detail.bookedSeats.includes(seat)));
      setDetailShowtime(detail.showtime);
      setDetailRoom(detail.room);
      setBookedSeats(detail.bookedSeats);
    } catch (err) {
      if (requestId.current !== current) return;
      setDetailError(err instanceof Error ? err.message : 'Không thể tải sơ đồ ghế suất chiếu.');
    } finally {
      if (requestId.current === current) setDetailLoading(false);
    }
  }, []);

  useEffect(() => {
    setSeats([]);
    setErrorText('');
    setExpired(false);
    setTimerKey(n => n + 1);
    setDetailShowtime(null);
    setDetailRoom(null);
    setBookedSeats([]);
    void loadShowtimeDetail(selectedShowtimeId);
    if (!selectedShowtimeId) return;
    const refresh = () => {
      if (!document.hidden) void loadShowtimeDetail(selectedShowtimeId, true);
    };
    const timer = window.setInterval(refresh, 15000);
    window.addEventListener('focus', refresh);
    return () => {
      ++requestId.current;
      window.clearInterval(timer);
      window.removeEventListener('focus', refresh);
    };
  }, [selectedShowtimeId, loadShowtimeDetail]);

  if (!user) {
    return (
      <div className="container page-section">
        <Link to="/dang-nhap">Vui lòng đăng nhập để đặt vé</Link>
      </div>
    );
  }
  if (loading) return <div className="container page-section"><Loading /></div>;
  if (error) return <div className="container page-section"><ErrorMessage message={error} onRetry={retry} /></div>;

  const movie = movies.find(item => item.id === id);
  if (!movie) {
    return (
      <div className="container page-section">
        <h1>Không tìm thấy phim</h1>
        <Link to="/phim">← Quay lại danh sách phim</Link>
      </div>
    );
  }

  const activeShowtime = detailShowtime || movieShowtimes.find(st => st.id === selectedShowtimeId) || null;
  const activeRoom =
    detailRoom ||
    (activeShowtime ? rooms.find(r => r.id === activeShowtime.roomId) || activeShowtime.room || null : null);

  const vipRows = activeRoom?.vipRows || [];
  const regularPrice = activeShowtime?.price ?? movie.price;
  const vipPrice = activeShowtime?.vipPrice ?? regularPrice;

  const estimatedTotal = seats.reduce(
    (sum, seat) => sum + (isVipSeat(seat, vipRows) ? vipPrice : regularPrice),
    0
  );

  function selectShowtime(stId: string) {
    setSearchParams({ showtimeId: stId }, { replace: true });
  }

  function toggleSeat(seat: string) {
    if (expired || bookedSeats.includes(seat)) return;
    setSeats(prev => {
      if (prev.includes(seat)) return prev.filter(item => item !== seat);
      if (prev.length >= 8) {
        setErrorText('Chỉ được chọn tối đa 8 ghế mỗi lần đặt.');
        return prev;
      }
      setErrorText('');
      return [...prev, seat].sort();
    });
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting || detailLoading || detailError || detailShowtime?.id !== selectedShowtimeId) return;
    if (!activeShowtime) return setErrorText('Hiện chưa có suất chiếu khả dụng để đặt.');
    if (expired) return setErrorText('Đã hết thời gian chọn ghế. Hãy bắt đầu lại.');
    if (seats.length === 0) return setErrorText('Hãy chọn ít nhất một ghế.');

    try {
      setSubmitting(true);
      setErrorText('');
      await bookingService.createBooking({
        showtimeId: activeShowtime.id,
        seats,
      });
      await refreshTickets();
      navigate('/ve-cua-toi', { state: { justBooked: true } });
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setErrorText(err.message);
        setSeats([]);
        await loadShowtimeDetail(activeShowtime.id);
      } else {
        setErrorText(err instanceof Error ? err.message : 'Đặt vé thất bại. Vui lòng thử lại.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="container page-section">
      <div className="page-title">
        <p className="eyebrow">ĐẶT VÉ XEM PHIM</p>
        <h1>Chọn suất chiếu và ghế</h1>
        <p>Giá vé VIP và tình trạng ghế được xác thực trực tiếp từ máy chủ.</p>
      </div>

      {movieShowtimes.length === 0 ? (
        <div className="status-panel">
          <h2>Phim chưa có suất chiếu sắp tới</h2>
          <p>Quản trị viên chưa xếp lịch chiếu cho phim <strong>{movie.title}</strong>.</p>
          <Link to="/phim" className="btn btn-primary">Chọn phim khác →</Link>
        </div>
      ) : (
        <div className="booking-layout">
          <form className="booking-main" onSubmit={handleSubmit} noValidate>
            <section className="booking-step">
              <h2><span>1</span> Chọn suất chiếu & phòng</h2>
              <div className="showtime-list">
                {movieShowtimes.map(st => {
                  const roomName = st.room?.name || rooms.find(r => r.id === st.roomId)?.name || 'Phòng chiếu';
                  return (
                    <button
                      type="button"
                      key={st.id}
                      className={`time-chip showtime-chip-rich ${selectedShowtimeId === st.id ? 'selected' : ''}`}
                      onClick={() => selectShowtime(st.id)}
                    >
                      <span>{formatShowtimeOption(st.startTime)}</span>
                      <small>{roomName}</small>
                    </button>
                  );
                })}
              </div>
              {activeShowtime && (
                <p className="muted" style={{ marginTop: 12 }}>
                  Giá ghế thường: <strong>{formatPrice(regularPrice)}</strong> · Giá ghế VIP: <strong>{formatPrice(vipPrice)}</strong>
                </p>
              )}
            </section>

            <section className="booking-step">
              <h2><span>2</span> Chọn ghế ({activeRoom?.name || 'Đang tải phòng'})</h2>
              <CountdownTimer key={timerKey} onExpire={() => { setExpired(true); setSeats([]); }} />
              {expired && (
                <p className="form-error" role="alert">
                  Hết 5 phút chọn ghế.{' '}
                  <button
                    className="inline-button"
                    type="button"
                    onClick={() => {
                      setExpired(false);
                      setTimerKey(n => n + 1);
                      setDetailShowtime(null);
    setDetailRoom(null);
    setBookedSeats([]);
    void loadShowtimeDetail(selectedShowtimeId);
    if (!selectedShowtimeId) return;
    const refresh = () => {
      if (!document.hidden) void loadShowtimeDetail(selectedShowtimeId, true);
    };
    const timer = window.setInterval(refresh, 15000);
    window.addEventListener('focus', refresh);
    return () => {
      ++requestId.current;
      window.clearInterval(timer);
      window.removeEventListener('focus', refresh);
    };
                    }}
                  >
                    Bắt đầu lại
                  </button>
                </p>
              )}
              {detailLoading ? (
                <Loading />
              ) : detailError ? (
                <ErrorMessage message={detailError} onRetry={() => void loadShowtimeDetail(selectedShowtimeId)} />
              ) : activeRoom ? (
                <SeatMap
                  rows={activeRoom.rows}
                  cols={activeRoom.cols}
                  vipRows={vipRows}
                  selectedSeats={seats}
                  occupiedSeats={bookedSeats}
                  onToggle={toggleSeat}
                  disabled={expired || submitting}
                />
              ) : (
                <p className="muted">Không tìm thấy thông tin phòng chiếu.</p>
              )}
            </section>

            <section className="booking-step">
              <h2><span>3</span> Xác nhận người đặt</h2>
              <div className="form-two">
                <label className="form-label">Họ tên<input value={user.name} disabled /></label>
                <label className="form-label">Email<input value={user.email} disabled /></label>
              </div>
              {errorText && <p className="form-error" role="alert">{errorText}</p>}
              <button
                className="btn btn-primary btn-large"
                type="submit"
                disabled={expired || submitting || detailLoading || !!detailError || !activeShowtime || !seats.length}
              >
                {submitting ? 'Đang xử lý đặt vé...' : 'Xác nhận đặt vé →'}
              </button>
            </section>
          </form>

          <aside className="booking-summary">
            <h2>Thông tin đặt vé</h2>
            <div className="summary-movie">
              <div className="mini-poster"><MoviePoster movie={movie} /></div>
              <div>
                <h3>{movie.title}</h3>
                <p>{movie.genre}</p>
                <span className="age-mark">{movie.age}</span>
              </div>
            </div>
            <dl className="summary-lines">
              <div><dt>Phòng</dt><dd>{activeRoom?.name || 'Đang tải...'}</dd></div>
              <div><dt>Suất chiếu</dt><dd>{activeShowtime ? formatShowtimeOption(activeShowtime.startTime) : 'Chưa chọn'}</dd></div>
              <div>
                <dt>Ghế</dt>
                <dd>
                  {seats.length
                    ? seats.map(s => `${s}${isVipSeat(s, vipRows) ? ' (VIP)' : ''}`).join(', ')
                    : 'Chưa chọn'}
                </dd>
              </div>
              <div><dt>Số lượng</dt><dd>{seats.length} vé</dd></div>
            </dl>
            <div className="total-line">
              <span>Tổng cộng</span>
              <strong>{formatPrice(estimatedTotal)}</strong>
            </div>
            <p className="summary-note">
              Ghế được khóa ngay khi xác nhận để tránh trùng lặp giữa nhiều người dùng. Tối đa 8 ghế/lần.
            </p>
          </aside>
        </div>
      )}
    </div>
  );
}
