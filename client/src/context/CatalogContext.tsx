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
  refreshRooms: () => Promise<void>;
  refreshShowtimes: () => Promise<void>;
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
  const [reloadTick, setReloadTick] = useState(0);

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
  }, [loadAll, reloadTick]);

  const refreshRooms = useCallback(async () => {
    const roomList = await roomService.getRooms();
    setRooms(roomList);
  }, []);

  const refreshShowtimes = useCallback(async () => {
    const showtimeList = await movieService.getShowtimes();
    setShowtimes(showtimeList);
  }, []);

  async function createRoom(payload: CreateRoomPayload): Promise<Room> {
    const created = await roomService.createRoom(payload);
    await refreshRooms();
    return created;
  }

  async function updateRoom(id: string, payload: CreateRoomPayload): Promise<Room> {
    const updated = await roomService.updateRoom(id, payload);
    await Promise.all([refreshRooms(), refreshShowtimes()]);
    return updated;
  }

  async function deleteRoom(id: string): Promise<void> {
    await roomService.deleteRoom(id);
    await refreshRooms();
  }

  async function createShowtime(payload: CreateShowtimePayload): Promise<Showtime> {
    const created = await movieService.createShowtime(payload);
    await refreshShowtimes();
    return created;
  }

  async function updateShowtime(
    id: string,
    payload: CreateShowtimePayload
  ): Promise<Showtime> {
    const updated = await movieService.updateShowtime(id, payload);
    await refreshShowtimes();
    return updated;
  }

  async function deleteShowtime(id: string): Promise<void> {
    await movieService.deleteShowtime(id);
    await refreshShowtimes();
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
        retry: () => setReloadTick((n) => n + 1),
        refreshRooms,
        refreshShowtimes,
        createRoom,
        updateRoom,
        deleteRoom,
        createShowtime,
        updateShowtime,
        deleteShowtime,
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
