import type {
  Cinema,
  CreateMoviePayload,
  CreateShowtimePayload,
  Movie,
  Showtime,
  ShowtimeDetailResponse,
  UpdateMoviePayload,
} from '../types/index';
import { ApiError, api } from './api';

function normalizeShowtime(raw: Showtime): Showtime {
  const rawRoomId =
    raw.roomId && typeof raw.roomId === 'object'
      ? (raw.roomId as { id?: string; _id?: string }).id ||
        (raw.roomId as { _id?: string })._id ||
        ''
      : String(raw.roomId || '');

  const normalizedRoom = raw.room
    ? {
        id: raw.room.id || raw.room._id || rawRoomId,
        _id: raw.room._id || raw.room.id || rawRoomId,
        name: raw.room.name,
        cinemaId: raw.room.cinemaId,
        capacity: raw.room.capacity,
        rows: Number(raw.room.rows),
        cols: Number(raw.room.cols),
        vipRows: Array.isArray(raw.room.vipRows) ? raw.room.vipRows.map(Number) : [],
      }
    : null;

  return {
    id: raw.id || raw._id || '',
    _id: raw._id || raw.id,
    movieId: String(raw.movieId),
    roomId: rawRoomId,
    room: normalizedRoom,
    startTime: raw.startTime,
    endTime: raw.endTime,
    price: Number(raw.price),
    vipPrice: Number(raw.vipPrice ?? raw.price),
    bookedSeats: Array.isArray(raw.bookedSeats) ? raw.bookedSeats : [],
  };
}

export async function getMovies(): Promise<Movie[]> {
  return api.get<Movie[]>('/movies');
}

export async function createMovie(movieData: CreateMoviePayload): Promise<Movie> {
  return api.post<Movie>('/movies', movieData);
}

export async function updateMovie(
  id: string,
  movieData: UpdateMoviePayload
): Promise<Movie> {
  return api.put<Movie>('/movies/' + encodeURIComponent(id), movieData);
}

export function saveMovie(movie: Movie, editing: boolean): Promise<Movie> {
  return editing ? updateMovie(movie.id, movie) : createMovie(movie);
}

export async function deleteMovie(id: string): Promise<void> {
  await api.delete<void>('/movies/' + encodeURIComponent(id));
}

export async function getCinemas(): Promise<Cinema[]> {
  return api.get<Cinema[]>('/cinemas');
}

export function saveCinema(cinema: Cinema): Promise<Cinema> {
  return cinema.id ? api.put<Cinema>('/cinemas/' + encodeURIComponent(cinema.id), cinema)
    : api.post<Cinema>('/cinemas', cinema);
}

export async function getMovieById(id: string): Promise<Movie> {
  return api.get<Movie>('/movies/' + encodeURIComponent(id));
}

export async function getShowtimes(params?: {
  movieId?: string;
  date?: string;
  cinemaId?: string;
}): Promise<Showtime[]> {
  const query = new URLSearchParams();
  if (params?.movieId) query.set('movieId', params.movieId);
  if (params?.cinemaId) query.set('cinemaId', params.cinemaId);
  if (params?.date) query.set('date', params.date);
  const qs = query.toString();
  const list = await api.get<Showtime[]>(`/showtimes${qs ? `?${qs}` : ''}`);
  return list.map(normalizeShowtime);
}

export async function getShowtimesByMovie(movieId: string): Promise<Showtime[]> {
  return getShowtimes({ movieId });
}

export async function getShowtimeDetail(id: string, signal?: AbortSignal): Promise<ShowtimeDetailResponse> {
  const res = await api.get<ShowtimeDetailResponse>('/showtimes/' + encodeURIComponent(id), { signal });
  if (!res.version || !res.room || !Array.isArray(res.bookedSeats)) {
    throw new ApiError('Không thể xác nhận sơ đồ ghế', 502);
  }
  return {
    version: res.version,
    showtime: normalizeShowtime(res.showtime),
    room: {
      id: res.room.id || res.room._id || '',
      _id: res.room._id || res.room.id,
      name: res.room.name,
      cinemaId: res.room.cinemaId,
      capacity: res.room.capacity,
      rows: Number(res.room.rows),
      cols: Number(res.room.cols),
      vipRows: Array.isArray(res.room.vipRows) ? res.room.vipRows.map(Number) : [],
    },
    bookedSeats: Array.isArray(res.bookedSeats) ? res.bookedSeats : [],
  };
}

export async function createShowtime(payload: CreateShowtimePayload): Promise<Showtime> {
  const created = await api.post<Showtime>('/showtimes', payload);
  return normalizeShowtime(created);
}

export async function updateShowtime(
  id: string,
  payload: CreateShowtimePayload
): Promise<Showtime> {
  const updated = await api.put<Showtime>(`/showtimes/${id}`, payload);
  return normalizeShowtime(updated);
}

export async function deleteShowtime(id: string): Promise<void> {
  await api.delete<{ message: string }>(`/showtimes/${id}`);
}
