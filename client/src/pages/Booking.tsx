import type { FormEvent } from 'react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { MoviePoster } from '../components/MovieCard';
import SeatMap from '../components/SeatMap';
import MatrixSeatMap from '../components/MatrixSeatMap';
import CountdownTimer from '../components/CountdownTimer';
import { Loading, ErrorMessage } from '../components/Status';
import { useApp } from '../context/AppContext';
import { useCatalog } from '../context/CatalogContext';
import { ApiError } from '../services/api';
import * as bookingService from '../services/bookingService';
import * as movieService from '../services/movieService';
import type { Room, Showtime } from '../types/index';
import { cinemaDate, timeZone } from '../utils/cinemaTime';
import { formatPrice, isValidPhone } from '../utils/booking';

function formatShowtimeOption(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('vi-VN', { timeZone,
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
  const { movies, showtimes, rooms, cinemas, loading, error, retry } = useCatalog();
  const navigate = useNavigate();

  const [phone, setPhone] = useState('');
  const upcoming = useMemo(
    () =>
      showtimes
        .filter(st => st.movieId === id && cinemas.some(c => c.id === st.room?.cinemaId) && new Date(st.startTime).getTime() > Date.now())
        .sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime()),
    [showtimes, cinemas, id]
  );

  const queryShowtimeId = searchParams.get('showtimeId') || '';
  const requested = upcoming.find(st => st.id === queryShowtimeId);
  const cinemaId = requested?.room?.cinemaId || searchParams.get('cinemaId') || upcoming[0]?.room?.cinemaId || '';
  const cinema = cinemas.find(c => c.id === cinemaId);
  const inCinema = upcoming.filter(st => st.room?.cinemaId === cinemaId);
  const dates = [...new Set(inCinema.map(st => cinemaDate(st.startTime)))];
  const date = requested ? cinemaDate(requested.startTime) : searchParams.get('date') || dates[0] || '';
  const movieShowtimes = inCinema.filter(st => cinemaDate(st.startTime) === date);
  const selectedShowtimeId = requested?.id || movieShowtimes[0]?.id || '';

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

  const version = useRef('');
  const requestId = useRef(0);
  const pending = useRef<AbortController | null>(null);
  const chosen = useRef<string[]>([]);
  chosen.current = seats;
  const loadShowtimeDetail = useCallback(async (stId: string, silent = false) => {
    if (silent && pending.current) return;
    pending.current?.abort();
    const current = ++requestId.current;
    if (!stId) {
      setDetailError('');
      setDetailLoading(false);
      setDetailShowtime(null);
      setDetailRoom(null);
      setBookedSeats([]);
      return;
    }
    try {
      if (!silent) setDetailLoading(true);
      pending.current = new AbortController();
      const detail = await movieService.getShowtimeDetail(stId, pending.current.signal);
      if (requestId.current !== current) return;
      if (detail.room.cinemaId !== cinemaId || detail.showtime.movieId !== id ||
          cinemaDate(detail.showtime.startTime) !== date) {
        throw new Error('Suất chiếu đã thay đổi. Hãy tải lại danh sách suất.');
      }
      setDetailError('');
      if (version.current && version.current !== detail.version) {
        setSeats([]);
        setErrorText('Suất chiếu hoặc giá đã thay đổi. Vui lòng chọn lại ghế.');
      }
      version.current = detail.version;
      const conflicts = chosen.current.filter(seat => detail.bookedSeats.includes(seat));
      if (conflicts.length) setErrorText('Ghế đã có người đặt: ' + conflicts.join(', '));
      setSeats(prev => prev.filter(seat => !detail.bookedSeats.includes(seat)));
      setDetailShowtime(detail.showtime);
      setDetailRoom(detail.room);
      setBookedSeats(detail.bookedSeats);
    } catch (err) {
      if (requestId.current !== current) return;
      setDetailError(err instanceof Error ? err.message : 'Không thể tải sơ đồ ghế suất chiếu.');
    } finally {
      if (requestId.current === current) {
        pending.current = null;
        setDetailLoading(false);
      }
    }
  }, [cinemaId, date, id]);

  useEffect(() => {
    setSeats([]);
    setErrorText('');
    setExpired(false);
    setTimerKey(n => n + 1);
    version.current = '';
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
      pending.current?.abort();
      pending.current = null;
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
    if (!isValidPhone(phone)) return setErrorText('Số điện thoại phải gồm 10 chữ số và bắt đầu bằng 0.');
    if (seats.length === 0) return setErrorText('Hãy chọn ít nhất một ghế.');

    try {
      setSubmitting(true);
      setErrorText('');
      await bookingService.createBooking({
        showtimeId: activeShowtime.id,
        phone,
        version: version.current,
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

      <div className="filter-bar">
        <label className="select-wrap">Rạp chiếu{' '}
          <select value={cinemaId} disabled={submitting}
            onChange={event => setSearchParams({ cinemaId: event.target.value }, { replace: true })}>
            {!cinema && <option value="">Chọn rạp</option>}
            {cinemas.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
        <div className="date-list" aria-label="Ngày chiếu">
          {dates.map(day => (
            <button key={day} type="button" disabled={submitting} aria-pressed={date === day}
              className={'date-chip' + (date === day ? ' selected' : '')}
              onClick={() => setSearchParams({ cinemaId, date: day }, { replace: true })}>
              {day.split('-').reverse().join('/')}
            </button>
          ))}
        </div>
      </div>
      {movieShowtimes.length === 0 ? (
        <div className="status-panel">
          <h2>Không có suất chiếu phù hợp tại rạp này</h2>
          <p>Hãy chọn rạp hoặc ngày khác cho phim <strong>{movie.title}</strong>.</p>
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
                      disabled={submitting}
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
                      setSeats([]);
                      setErrorText('');
                      void loadShowtimeDetail(selectedShowtimeId);
                    }}
                  >
                    Bắt đầu lại
                  </button>
                </p>
              )}
              {detailLoading ? (
                <Loading />
              ) : detailError ? (
                <div onClick={event => event.preventDefault()}>
                  <ErrorMessage message={detailError} onRetry={() => void loadShowtimeDetail(selectedShowtimeId)} />
                </div>
              ) : activeRoom ? (
                activeRoom.cols === 10 && !vipRows.length ? (
                  <SeatMap capacity={activeRoom.capacity ?? activeRoom.rows * 10}
                    selectedSeats={seats} occupiedSeats={bookedSeats} onToggle={toggleSeat}
                    disabled={expired || submitting} />
                ) : (
                  <MatrixSeatMap
                    capacity={activeRoom.capacity}
                    rows={activeRoom.rows}
                    cols={activeRoom.cols}
                    vipRows={vipRows}
                    selectedSeats={seats}
                    occupiedSeats={bookedSeats}
                    onToggle={toggleSeat}
                    disabled={expired || submitting}
                  />
                )
              ) : (
                <p className="muted">Không tìm thấy thông tin phòng chiếu.</p>
              )}
            </section>

            <section className="booking-step">
              <h2><span>3</span> Xác nhận người đặt</h2>
              <div className="form-two">
                <label className="form-label">Họ tên<input value={user.name} disabled /></label>
                <label className="form-label">Email<input value={user.email} disabled /></label>
                <label className="form-label">Số điện thoại *
                  <input type="tel" required autoComplete="tel" inputMode="numeric"
                    value={phone} onChange={e => { setPhone(e.target.value); setErrorText(''); }} />
                </label>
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
              <div><dt>Rạp</dt><dd>{cinema?.name}</dd></div>
              <div><dt>Địa chỉ</dt><dd>{cinema?.address}</dd></div>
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
