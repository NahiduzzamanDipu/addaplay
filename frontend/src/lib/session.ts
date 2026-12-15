export interface StoredRoomSession {
  roomCode: string;
  playerId: string;
  sessionToken: string;
  nickname: string;
  avatarId: string;
  savedAt: number;
}

const SESSION_PREFIX = 'addaplay_room_session_';
const LAST_ROOM_KEY = 'addaplay_last_room';
const CREATOR_TOKEN_KEY = 'addaplay_creator_token';
const CLIENT_ID_KEY = 'addaplay_client_id';
const CLIENT_ID_PATTERN = /^[A-Za-z0-9_-]{4,64}$/;

let memoryClientId: string | null = null;

export function saveRoomSession(session: StoredRoomSession): void {
  const code = session.roomCode.toUpperCase();
  try {
    const payload = JSON.stringify({ ...session, roomCode: code, savedAt: Date.now() });
    localStorage.setItem(`${SESSION_PREFIX}${code}`, payload);
    localStorage.setItem(LAST_ROOM_KEY, code);
  } catch {
    // Ignore storage quota issues
  }
}

export function getRoomSession(roomCode: string): StoredRoomSession | null {
  try {
    const raw = localStorage.getItem(`${SESSION_PREFIX}${roomCode.toUpperCase()}`);
    if (!raw) return null;
    return JSON.parse(raw) as StoredRoomSession;
  } catch {
    return null;
  }
}

export function clearRoomSession(roomCode: string): void {
  try {
    const code = roomCode.toUpperCase();
    localStorage.removeItem(`${SESSION_PREFIX}${code}`);
    if (localStorage.getItem(LAST_ROOM_KEY) === code) {
      localStorage.removeItem(LAST_ROOM_KEY);
    }
  } catch {
    // Ignore
  }
}

export function getLastActiveSession(): StoredRoomSession | null {
  try {
    const lastCode = localStorage.getItem(LAST_ROOM_KEY);
    if (!lastCode) return null;
    const session = getRoomSession(lastCode);
    if (!session) return null;
    // Expire hint after 6 hours
    if (Date.now() - session.savedAt > 6 * 60 * 60 * 1000) {
      clearRoomSession(lastCode);
      return null;
    }
    return session;
  } catch {
    return null;
  }
}

export function getOrCreateCreatorToken(): string {
  try {
    let token = localStorage.getItem(CREATOR_TOKEN_KEY);
    if (!token) {
      token =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `creator-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
      localStorage.setItem(CREATOR_TOKEN_KEY, token);
    }
    return token;
  } catch {
    return 'anonymous-device';
  }
}

export function getOrCreateClientId(): string {
  try {
    const existing = localStorage.getItem(CLIENT_ID_KEY);
    if (existing && CLIENT_ID_PATTERN.test(existing)) {
      return existing;
    }
    const generated =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `ap_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
    localStorage.setItem(CLIENT_ID_KEY, generated);
    return generated;
  } catch {
    if (!memoryClientId) {
      memoryClientId =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `ap_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
    }
    return memoryClientId;
  }
}
