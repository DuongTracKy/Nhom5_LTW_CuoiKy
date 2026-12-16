import type { CreateRoomPayload, Room } from '../types/index';
import { api } from './api';

function normalizeRoom(raw: Room): Room {
  return {
    id: raw.id || raw._id || '',
    _id: raw._id || raw.id,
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
  return rooms.map(normalizeRoom);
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
