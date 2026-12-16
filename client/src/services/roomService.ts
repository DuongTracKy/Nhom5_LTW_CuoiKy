import type { CreateRoomPayload, Room } from '../types/index';
import { api } from './api';

export function normalizeRoom(raw: Room, fallbackId = ''): Room {
  return {
    id: raw.id || raw._id || fallbackId,
    _id: raw._id || raw.id || fallbackId,
    name: raw.name,
    cinemaId: raw.cinemaId,
    capacity: raw.capacity,
    rows: Number(raw.rows),
    cols: Number(raw.cols),
    vipRows: Array.isArray(raw.vipRows) ? raw.vipRows.map(Number) : [],
  };
}

export async function getRooms(cinemaId?: string): Promise<Room[]> {
  const rooms = await api.get<Room[]>('/rooms' + (cinemaId ? '?cinemaId=' + encodeURIComponent(cinemaId) : ''));
  return rooms.map(room => normalizeRoom(room));
}

export async function createRoom(payload: CreateRoomPayload): Promise<Room> {
  const room = await api.post<Room>('/rooms', payload);
  return normalizeRoom(room);
}

export async function updateRoom(id: string, payload: CreateRoomPayload): Promise<Room> {
  const room = await api.put<Room>(`/rooms/${id}`, payload);
  return normalizeRoom(room);
}

export async function deleteRoom(id: string): Promise<void> {
  await api.delete<{ message: string }>(`/rooms/${id}`);
}
