import type {
  Booking,
  CreateBookingPayload,
  RevenueStats,
} from '../types/index';
import { api } from './api';
import { getShowtimeDetail } from './movieService';

function normalizeBooking(raw: Booking): Booking {
  if (raw.status !== 'paid' && raw.status !== 'cancelled') {
    throw new Error('Trạng thái vé không hợp lệ');
  }
  return {
    ...raw,
    id: raw.id || raw._id || '',
    _id: raw._id || raw.id,
  };
}

export async function getBookedSeats(showtimeId: string): Promise<string[]> {
  const detail = await getShowtimeDetail(showtimeId);
  return detail.bookedSeats;
}

export async function createBooking(payload: CreateBookingPayload): Promise<Booking> {
  const created = await api.post<Booking>('/bookings', {
    showtimeId: payload.showtimeId,
    seats: payload.seats,
    version: payload.version,
    phone: payload.phone.trim(),
  });
  return normalizeBooking(created);
}

export async function getMyBookings(): Promise<Booking[]> {
  const list = await api.get<Booking[]>('/bookings/my-tickets');
  return list.map(normalizeBooking);
}

export async function getAllBookings(): Promise<Booking[]> {
  const list = await api.get<Booking[]>('/bookings');
  return list.map(normalizeBooking);
}

export async function getBookingsPage(page: number) {
  const result = await api.get<{ items: Booking[]; hasNext: boolean }>(`/bookings?page=${page}&limit=12`);
  return { ...result, items: result.items.map(normalizeBooking) };
}

export async function cancelBooking(bookingId: string): Promise<Booking> {
  const response = await api.patch<{ message?: string; booking?: Booking } | Booking>(
    `/bookings/${bookingId}/cancel`
  );
  const raw =
    response && typeof response === 'object' && 'booking' in response && response.booking
      ? response.booking
      : (response as Booking);
  return normalizeBooking(raw);
}

export async function getRevenueStats(): Promise<RevenueStats> {
  return api.get<RevenueStats>('/bookings/stats');
}
