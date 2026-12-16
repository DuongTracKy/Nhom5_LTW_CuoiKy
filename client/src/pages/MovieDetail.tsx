import { timeZone } from '../utils/cinemaTime';
import { useCatalog } from '../context/CatalogContext';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import useUpcomingShows from '../hooks/useUpcomingShows';
import MovieTrailer from '../components/MovieTrailer';
import { MoviePoster } from '../components/MovieCard';
import { Loading, ErrorMessage } from '../components/Status';
import { formatPrice } from '../utils/booking';

function formatShowtimeLabel(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const datePart = d.toLocaleDateString('vi-VN', { timeZone, day: '2-digit', month: '2-digit' });
  const timePart = d.toLocaleTimeString('vi-VN', { timeZone, hour: '2-digit', minute: '2-digit', hour12: false });
  return `${datePart} · ${timePart}`;
}

export default function MovieDetail() {
  const { id } = useParams();
  const { movies: data, cinemas, rooms, loading, error, retry } = useCatalog();
  const { user } = useApp();
  const navigate = useNavigate();
  const { state } = useLocation();
  const upcomingShowtimes = useUpcomingShows(id);
  if (loading) return <div className="container page-section"><Loading /></div>;
  if (error) return <div className="container page-section"><ErrorMessage message={error} onRetry={retry} /></div>;

  const movie = data?.find(item => item.id === id);
  if (!movie) return <div className="container page-section"><h1>Không tìm thấy phim</h1><Link to="/phim">← Quay lại danh sách phim</Link></div>;

  const bookingUrl = (slot: string) => `/dat-ve/${movie.id}?showtimeId=${encodeURIComponent(slot)}`;

  const minPrice = upcomingShowtimes.length
    ? Math.min(...upcomingShowtimes.map(st => st.price))
    : movie.price;

  return (
    <div className="container page-section">
      <div className="breadcrumb"><Link to="/">Trang chủ</Link> / <Link to="/phim">Phim</Link> / {movie.title}</div>
      {state?.expiredShowtime && (
        <p role="alert" className="notice">Hết 5 phút chọn ghế. Các ghế đã được bỏ chọn.{' '}
          <button type="button" className="inline-button" onClick={() =>
            navigate(bookingUrl(state.expiredShowtime), { replace: true })}>Bắt đầu lại</button>
        </p>
      )}
      <div className="detail-layout">
        <div className="detail-media-card">
          <div className="detail-poster">
            <MoviePoster movie={movie} large />
            {movie.poster_url && <img key={movie.poster_url} className="poster-image" src={movie.poster_url}
              alt="" onError={event => { event.currentTarget.hidden = true; }} />}
          </div>
          <div className="section showtime-box">
            <div className="section-heading"><div><p className="eyebrow">LỊCH CHIẾU HIỆN CÓ</p><h2>Các suất chiếu</h2></div></div>
            {upcomingShowtimes.length === 0 ? (
              <p className="muted">Hiện chưa có suất chiếu sắp tới cho phim này.
                {movie.showtimes.length > 0 && <><br />Giờ tham khảo (chưa mở bán): {movie.showtimes.join(', ')}</>}
              </p>
            ) : (
              <div className="showtime-list">
                {upcomingShowtimes.map(st => {
                  const roomName = st.room?.name || rooms.find(r => r.id === st.roomId)?.name || 'Phòng chiếu';
                  return (
                    <Link
                      key={st.id}
                      to={user ? bookingUrl(st.id) : '/dang-nhap'}
                      state={user ? undefined : { from: bookingUrl(st.id) }}
                      className="time-chip showtime-chip-rich"
                    >
                      <span>{formatShowtimeLabel(st.startTime)}</span>
                      <small>{cinemas.find(c => c.id === st.room?.cinemaId)?.name} · {roomName}</small>
                    </Link>
                  );
                })}
              </div>
            )}
          </div>
        </div>
        <div className="detail-body">
          <p className="eyebrow">THÔNG TIN PHIM</p>
          <h1>{movie.title}</h1>
          <p className="detail-tagline">{movie.tagline}</p>
          <div className="movie-tags">{movie.rating > 0 && <span>⭐ {movie.rating}/10</span>}<span>{movie.age}</span><span>{movie.duration} phút</span></div>
          <dl className="movie-metadata">
            <div><dt>Thể loại</dt><dd>{movie.genre}</dd></div>
            <div><dt>Khởi chiếu</dt><dd>{movie.release.split('-').reverse().join('/')}</dd></div>
            <div><dt>Đạo diễn</dt><dd>{movie.director}</dd></div>
            <div><dt>Diễn viên</dt><dd>{movie.actors}</dd></div>
          </dl>
          <h2>Nội dung phim</h2>
          <p>{movie.description}</p>
          <MovieTrailer title={movie.title} videoId={movie.trailer_youtube_key} />
          <div className="detail-price">Giá vé từ <strong>{formatPrice(minPrice)}</strong></div>
          <Link to={`/dat-ve/${movie.id}`} className="btn btn-primary btn-large">🎟 Đặt vé ngay →</Link>
        </div>
      </div>
    </div>
  );
}
