export interface Filters {
  keyword: string;
  genre: string;
  date: string;
  status: string;
}

interface Props {
  genres: string[];
  value: Filters;
  onChange: (next: Filters) => void;
}

export default function MovieFilters({ genres, value, onChange }: Props) {
  const field = (key: keyof Filters) => ({
    value: value[key],
    onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
      onChange({ ...value, [key]: event.target.value }),
  });
  return (
    <div className="filter-bar movie-filters">
      <label className="search-field"><span>⌕</span>
        <input type="search" aria-label="Tên phim" placeholder="Tìm theo tên phim..." {...field('keyword')} />
      </label>
      <label className="select-wrap">Thể loại
        <select {...field('genre')}>
          <option value="">Tất cả</option>
          {genres.map(item => <option key={item}>{item}</option>)}
        </select>
      </label>
      <label className="select-wrap">Lịch chiếu
        <select {...field('status')}>
          <option value="">Tất cả</option>
          <option>Đang chiếu</option>
          <option>Sắp chiếu</option>
          <option>Chưa có lịch</option>
        </select>
      </label>
      <label className="select-wrap">Ngày chiếu
        <input type="date" {...field('date')} />
      </label>
    </div>
  );
}
