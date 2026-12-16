import { useState } from 'react';
import { useCatalog } from '../context/CatalogContext';
import useUpcomingShows from '../hooks/useUpcomingShows';
import { cinemaDate } from '../utils/cinemaTime';
import MovieCard from '../components/MovieCard';
import MovieFilters from '../components/MovieFilters';
import { Loading, ErrorMessage } from '../components/Status';

export default function Movies() {
  const { movies, loading, error, retry } = useCatalog();
  const upcoming = useUpcomingShows();
  const [filters, setFilters] = useState({ keyword: '', genre: '', status: '', date: '' });
  const { keyword, genre, date, status } = filters;
  const today = cinemaDate(new Date());
  const genres = [...new Set(movies.map(movie => movie.genre))];
  const dates = new Map<string, Set<string>>();
  for (const slot of upcoming) {
    const days = dates.get(slot.movieId) ?? new Set<string>();
    days.add(cinemaDate(slot.startTime));
    dates.set(slot.movieId, days);
  }
  const filtered = movies.filter(movie => {
    const days = dates.get(movie.id);
    const label = days?.has(today) ? 'Đang chiếu' :
      days?.size || movie.release > today ? 'Sắp chiếu' : 'Chưa có lịch';
    return movie.title.toLowerCase().includes(keyword.trim().toLowerCase()) &&
      (!genre || movie.genre === genre) && (!date || days?.has(date)) && (!status || status === label);
  });

  return (
    <div className="container page-section">
      <div className="page-title">
        <p className="eyebrow">LỊCH CHIẾU CỦA BẠN</p><h1>Phim tại rạp</h1>
        <p>Đang chiếu gồm phim còn suất hôm nay. Sắp chiếu gồm phim có lịch từ ngày mai hoặc chưa đến ngày khởi chiếu.</p>
      </div>
      <MovieFilters genres={genres} value={filters} onChange={setFilters} />
      {loading ? <Loading /> : error ? <ErrorMessage message={error} onRetry={retry} /> : <>
        <p className="result-count">Tìm thấy {filtered.length} bộ phim</p>
        {filtered.length ? <div className="movie-grid">{filtered.map(movie =>
          <MovieCard key={movie.id} movie={movie} />)}</div> :
          <div className="status-panel">Không tìm thấy phim phù hợp. Hãy thử từ khóa khác.</div>}
      </>}
    </div>
  );
}
