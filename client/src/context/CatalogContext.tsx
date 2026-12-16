import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import type {
  Cinema,
  CreateRoomPayload,
  CreateShowtimePayload,
  Movie,
  Room,
  Showtime,
} from '../types/index';
import * as movieService from '../services/movieService';
import * as roomService from '../services/roomService';

interface CatalogValue {
  movies: Movie[];
  saveMovie: (movie: Movie, editing: boolean) => Promise<void>;
  deleteMovie: (id: string) => Promise<void>;
  cinemas: Cinema[];
  saveCinema: (cinema: Cinema) => Promise<void>;
  rooms: Room[];
  showtimes: Showtime[];
  loading: boolean;
  error: string;
  retry: () => void;
  deleteCinema: (id: string) => Promise<void>;
  createRoom: (payload: CreateRoomPayload) => Promise<Room>;
  updateRoom: (id: string, payload: CreateRoomPayload) => Promise<Room>;
  deleteRoom: (id: string) => Promise<void>;
  createShowtime: (payload: CreateShowtimePayload) => Promise<Showtime>;
  updateShowtime: (id: string, payload: CreateShowtimePayload) => Promise<Showtime>;
  deleteShowtime: (id: string) => Promise<void>;
}

const CatalogContext = createContext<CatalogValue | undefined>(undefined);

export function CatalogProvider({ children }: { children: ReactNode }) {
  const [movies, setMovies] = useState<Movie[]>([]);
  const [cinemas, setCinemas] = useState<Cinema[]>([]);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [showtimes, setShowtimes] = useState<Showtime[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [movieList, cinemaList, roomList, showtimeList] = await Promise.all([
        movieService.getMovies(),
        movieService.getCinemas(),
        roomService.getRooms(),
        movieService.getShowtimes(),
      ]);
      setMovies(movieList);
      setCinemas(cinemaList);
      setRooms(roomList);
      setShowtimes(showtimeList);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tải dữ liệu rạp và lịch chiếu.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  async function refreshRooms() {
    setRooms(await roomService.getRooms());
  }

  async function refreshShowtimes() {
    setShowtimes(await movieService.getShowtimes());
  }

  async function saveAndRefresh<T>(operation: Promise<T>, refresh: () => Promise<unknown>) {
    const result = await operation;
    await refresh();
    return result;
  }

  return (
    <CatalogContext.Provider
      value={{
        movies,
        async saveMovie(movie, editing) {
          const saved = await movieService.saveMovie(movie, editing);
          setMovies(prev => editing ? prev.map(m => m.id === saved.id ? saved : m) : [...prev, saved]);
        },
        async deleteMovie(id) {
          await movieService.deleteMovie(id);
          setMovies(prev => prev.filter(m => m.id !== id));
        },
        cinemas,
        async saveCinema(cinema) {
          const saved = await movieService.saveCinema(cinema);
          setCinemas(prev => cinema.id ? prev.map(c => c.id === saved.id ? saved : c) : [...prev, saved]);
        },
        rooms,
        showtimes,
        loading,
        error,
        retry: loadAll,
        async deleteCinema(id) {
          await movieService.deleteCinema(id);
          setCinemas(prev => prev.filter(c => c.id !== id));
        },
        createRoom: data => saveAndRefresh(roomService.createRoom(data), refreshRooms),
        updateRoom: (id, data) => saveAndRefresh(roomService.updateRoom(id, data),
          () => Promise.all([refreshRooms(), refreshShowtimes()])),
        deleteRoom: id => saveAndRefresh(roomService.deleteRoom(id), refreshRooms),
        createShowtime: data => saveAndRefresh(movieService.createShowtime(data), refreshShowtimes),
        updateShowtime: (id, data) => saveAndRefresh(movieService.updateShowtime(id, data), refreshShowtimes),
        deleteShowtime: id => saveAndRefresh(movieService.deleteShowtime(id), refreshShowtimes),
      }}
    >
      {children}
    </CatalogContext.Provider>
  );
}

export function useCatalog(): CatalogValue {
  const context = useContext(CatalogContext);
  if (!context) throw new Error('useCatalog cần được sử dụng trong CatalogProvider');
  return context;
}
