export type UserRole = 'user' | 'admin';

export interface User {
  id: string;
  _id?: string;
  name: string;
  email: string;
  role: UserRole;
}

export interface Offer {
  id: string;
  title: string;
  category: string;
  short: string;
  date: string;
  style: string;
}

export interface MovieGenre {
  id: number;
  name: string;
}

export interface MovieCastMember {
  name: string;
  character: string;
  profile_path: string | null;
}

export interface Movie {
  id: string;
  tmdb_id?: number;
  title: string;
  original_title?: string;
  tagline: string;
  genre: string;
  genres?: MovieGenre[];
  duration: number;
  age: string;
  release: string;
  rating: number;
  emoji: string;
  poster: string;
  poster_url?: string;
  backdrop_url?: string;
  description: string;
  director: string;
  actors: string;
  price: number;
  showtimes: string[];
  spoken_languages?: string[];
  subtitles?: string[];
  trailer_youtube_key?: string;
  cast?: MovieCastMember[];
}

export interface Cinema {
  id: string;
  name: string;
  city: string;
  address: string;
  rooms: number;
}

export interface Room {
  cinemaId?: string;
  id: string;
  _id?: string;
  name: string;
  capacity?: number;
  rows: number;
  cols: number;
  vipRows: number[];
}

export interface Showtime {
  id: string;
  _id?: string;
  movieId: string;
  roomId: string;
  room?: Room | null;
  startTime: string;
  endTime: string;
  price: number;
  vipPrice: number;
  bookedSeats?: string[];
}

export interface ShowtimeDetailResponse {
  version: string;
  showtime: Showtime;
  room: Room;
  bookedSeats: string[];
}

export type BookingStatus = 'paid' | 'cancelled';

export interface PopulatedRoomRef {
  cinemaId?: string;
  id?: string;
  _id?: string;
  name: string;
}

export interface PopulatedShowtime {
  id?: string;
  _id?: string;
  movieId: string;
  roomId: string | PopulatedRoomRef | null;
  startTime: string;
  endTime: string;
  price: number;
  vipPrice: number;
}

export interface Booking {
  id: string;
  _id?: string;
  userId: string | null | { id?: string; _id?: string; name: string; email: string };
  showtimeId: string | PopulatedShowtime | null;
  phone?: string;
  snapshot?: {
    cinemaId: string; cinemaName: string; roomName: string; movieId: string;
    movieTitle: string; startTime: string; name: string; email?: string;
  };
  seats: string[];
  totalPrice: number;
  status: BookingStatus;
  createdAt: string;
  user?: { id: string; name: string; email: string };
}

export interface AuthResponse {
  user: User;
  token: string;
  message?: string;
}

export interface AdminStatusResponse {
  hasAdmin: boolean;
  requiresPasscode: boolean;
}

export interface AdminSetupPayload {
  name: string;
  email: string;
  password: string;
  passcode?: string;
}

export interface CreateRoomPayload {
  cinemaId: string;
  name: string;
  capacity?: number;
  rows: number;
  cols: number;
  vipRows: number[];
}

export type CreateMoviePayload = Omit<Movie, 'id'> & { id?: string };
export type UpdateMoviePayload = Partial<Omit<Movie, 'id'>>;

export interface CreateShowtimePayload {
  movieId: string;
  roomId: string;
  startTime: string;
  price: number;
  vipPrice: number;
  duration?: number;
}

export interface CreateBookingPayload {
  version: string;
  phone: string;
  showtimeId: string;
  seats: string[];
}

export interface DailyRevenue {
  date: string;
  revenue: number;
  tickets: number;
}

export interface MovieRevenue {
  movieId: string;
  title: string;
  revenue: number;
  tickets: number;
}

export interface RevenueStats {
  totalRevenue: number;
  totalBookings: number;
  totalTickets: number;
  revenueByDate: DailyRevenue[];
  revenueByMovie: MovieRevenue[];
}
