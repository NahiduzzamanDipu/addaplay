import type { ContentPack, GameCatalogItem, GameCategory, PublicRoomListing } from '../types';
import { getOrCreateCreatorToken } from './session';

export class ApiError extends Error {
  code: string;
  messageEn: string;
  messageBn: string;
  status: number;

  constructor(status: number, code: string, messageEn: string, messageBn: string) {
    super(messageEn);
    this.status = status;
    this.code = code;
    this.messageEn = messageEn;
    this.messageBn = messageBn;
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (!headers.has('Content-Type') && init.body) {
    headers.set('Content-Type', 'application/json');
  }
  const res = await fetch(path, { ...init, headers });
  if (res.status === 204) {
    return undefined as T;
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const detail = data?.detail;
    if (detail && typeof detail === 'object' && 'code' in detail) {
      throw new ApiError(
        res.status,
        String(detail.code),
        String(detail.message_en || 'Request failed'),
        String(detail.message_bn || detail.message_en || 'অনুরোধ ব্যর্থ হয়েছে')
      );
    }
    throw new ApiError(
      res.status,
      'REQUEST_ERROR',
      typeof detail === 'string' ? detail : 'Something went wrong. Please try again.',
      'কিছু একটা ভুল হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।'
    );
  }
  return data as T;
}

export const api = {
  getActivity: () => request<{ online: number; playing_now: number }>('/api/v1/activity'),

  listGames: (category?: string) =>
    request<{ categories: GameCategory[]; games: GameCatalogItem[]; total: number }>(
      `/api/v1/games${category && category !== 'all' ? `?category=${encodeURIComponent(category)}` : ''}`
    ),

  getGame: (slug: string) =>
    request<{ game: GameCatalogItem }>(`/api/v1/games/${encodeURIComponent(slug)}`),

  createRoom: (body: {
    nickname: string;
    avatar_id?: string;
    max_players: number;
    privacy: 'private' | 'public';
    selected_game: string;
    game_settings?: Record<string, unknown>;
  }) =>
    request<{
      room_code: string;
      player_id: string;
      avatar_id: string;
      session_token: string;
      is_host: boolean;
    }>('/api/v1/rooms', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  listPublicRooms: () =>
    request<{ rooms: PublicRoomListing[]; total: number }>('/api/v1/rooms/public'),

  inspectRoom: (code: string) =>
    request<{ room: Record<string, unknown>; joinable: boolean }>(
      `/api/v1/rooms/${encodeURIComponent(code.trim().toUpperCase())}`
    ),

  joinRoom: (code: string, body: { nickname: string; avatar_id?: string }) =>
    request<{
      room_code: string;
      player_id: string;
      avatar_id: string;
      session_token: string;
      is_host: boolean;
    }>(`/api/v1/rooms/${encodeURIComponent(code.trim().toUpperCase())}/join`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  getSessionState: (code: string, token: string) =>
    request<Record<string, unknown>>(
      `/api/v1/rooms/${encodeURIComponent(code.trim().toUpperCase())}/me`,
      {
        headers: { 'X-Player-Token': token },
      }
    ),

  getRoomHistory: (code: string, token: string) =>
    request<{ room_code: string; matches: Array<Record<string, unknown>> }>(
      `/api/v1/rooms/${encodeURIComponent(code.trim().toUpperCase())}/history`,
      {
        headers: { 'X-Player-Token': token },
      }
    ),

  listPacks: (gameType?: string) =>
    request<{ packs: ContentPack[]; total: number }>(
      `/api/v1/packs${gameType ? `?game_type=${encodeURIComponent(gameType)}` : ''}`,
      {
        headers: { 'X-Creator-Token': getOrCreateCreatorToken() },
      }
    ),

  createPack: (payload: Record<string, unknown>) =>
    request<{ pack: ContentPack }>('/api/v1/packs', {
      method: 'POST',
      headers: { 'X-Creator-Token': getOrCreateCreatorToken() },
      body: JSON.stringify(payload),
    }),

  deletePack: (packId: string) =>
    request<void>(`/api/v1/packs/${encodeURIComponent(packId)}`, {
      method: 'DELETE',
      headers: { 'X-Creator-Token': getOrCreateCreatorToken() },
    }),
};
