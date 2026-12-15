import { create } from 'zustand';
import { api } from '../lib/api';
import { getOrCreateClientId } from '../lib/session';

export type PresenceConnectionState = 'idle' | 'connecting' | 'connected' | 'reconnecting';

interface PresenceState {
  online: number;
  playingNow: number;
  hasData: boolean;
  connectionState: PresenceConnectionState;

  start: () => void;
  stop: () => void;
  _setCounts: (online: number, playingNow: number) => void;
}

const HEARTBEAT_MS = 15_000;
const MAX_BACKOFF_MS = 15_000;

let ws: WebSocket | null = null;
let heartbeatTimer: number | null = null;
let reconnectTimer: number | null = null;
let reconnectAttempts = 0;
let activeStarted = false;
let listenersBound = false;

function buildPresenceWsUrl(): string {
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}/ws/presence`;
}

function clearTimers(): void {
  if (heartbeatTimer !== null) {
    window.clearInterval(heartbeatTimer);
    heartbeatTimer = null;
  }
  if (reconnectTimer !== null) {
    window.clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
}

function sanitizeCount(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return null;
  }
  return Math.max(0, Math.floor(value));
}

export const usePresenceStore = create<PresenceState>((set, get) => {
  const fetchFallbackSnapshot = async () => {
    try {
      const data = await api.getActivity();
      const online = sanitizeCount(data.online);
      const playingNow = sanitizeCount(data.playing_now);
      if (online !== null && playingNow !== null) {
        set({
          online,
          playingNow: Math.min(playingNow, online),
          hasData: true,
        });
      }
    } catch {
      // Keep last valid counts without flickering
    }
  };

  const scheduleReconnect = () => {
    if (!activeStarted) return;
    if (reconnectTimer !== null) return;
    const baseDelay = Math.min(MAX_BACKOFF_MS, 1000 * Math.pow(2, reconnectAttempts));
    const jitter = Math.floor(Math.random() * 400);
    reconnectAttempts = Math.min(reconnectAttempts + 1, 5);
    set({ connectionState: 'reconnecting' });
    reconnectTimer = window.setTimeout(() => {
      reconnectTimer = null;
      openSocket();
    }, baseDelay + jitter);
  };

  const openSocket = () => {
    if (!activeStarted) return;
    if (typeof window === 'undefined' || typeof WebSocket === 'undefined') return;
    if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) {
      return;
    }

    clearTimers();
    set({ connectionState: reconnectAttempts > 0 ? 'reconnecting' : 'connecting' });

    let socket: WebSocket;
    try {
      socket = new WebSocket(buildPresenceWsUrl());
    } catch {
      void fetchFallbackSnapshot();
      scheduleReconnect();
      return;
    }

    ws = socket;

    socket.onopen = () => {
      if (ws !== socket) return;
      reconnectAttempts = 0;
      set({ connectionState: 'connected' });
      try {
        socket.send(
          JSON.stringify({
            type: 'hello',
            payload: { client_id: getOrCreateClientId() },
          })
        );
      } catch {
        // Ignore send errors on immediate close
      }
      heartbeatTimer = window.setInterval(() => {
        if (socket.readyState === WebSocket.OPEN) {
          try {
            socket.send(JSON.stringify({ type: 'ping', payload: {} }));
          } catch {
            // Reconnect handled on close
          }
        }
      }, HEARTBEAT_MS);
    };

    socket.onmessage = (event) => {
      if (ws !== socket) return;
      try {
        const msg = JSON.parse(event.data) as {
          type?: string;
          payload?: Record<string, unknown>;
        };
        if (msg.type === 'activity_update' && msg.payload) {
          const online = sanitizeCount(msg.payload.online);
          const playingNow = sanitizeCount(msg.payload.playing_now);
          if (online !== null && playingNow !== null) {
            set({
              online,
              playingNow: Math.min(playingNow, online),
              hasData: true,
            });
          }
        }
      } catch {
        // Ignore malformed frame
      }
    };

    socket.onerror = () => {
      // Browser always follows onerror with onclose; fetch fallback if no counts yet
      if (!get().hasData) {
        void fetchFallbackSnapshot();
      }
    };

    socket.onclose = () => {
      if (ws !== socket) return;
      ws = null;
      if (heartbeatTimer !== null) {
        window.clearInterval(heartbeatTimer);
        heartbeatTimer = null;
      }
      if (!activeStarted) {
        set({ connectionState: 'idle' });
        return;
      }
      if (!get().hasData) {
        void fetchFallbackSnapshot();
      }
      scheduleReconnect();
    };
  };

  const handleBrowserOnline = () => {
    if (!activeStarted) return;
    reconnectAttempts = 0;
    if (reconnectTimer !== null) {
      window.clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
    openSocket();
  };

  const handleVisibilityChange = () => {
    if (!activeStarted || typeof document === 'undefined') return;
    if (document.visibilityState === 'visible') {
      if (ws && ws.readyState === WebSocket.OPEN) {
        try {
          ws.send(JSON.stringify({ type: 'ping', payload: {} }));
        } catch {
          openSocket();
        }
      } else {
        reconnectAttempts = 0;
        if (reconnectTimer !== null) {
          window.clearTimeout(reconnectTimer);
          reconnectTimer = null;
        }
        openSocket();
      }
    }
  };

  const handlePageHide = () => {
    if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) {
      try {
        ws.close(1000, 'Page unloading');
      } catch {
        // Ignore
      }
    }
  };

  const bindWindowListeners = () => {
    if (listenersBound || typeof window === 'undefined') return;
    listenersBound = true;
    window.addEventListener('online', handleBrowserOnline);
    window.addEventListener('pagehide', handlePageHide);
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibilityChange);
    }
  };

  const unbindWindowListeners = () => {
    if (!listenersBound || typeof window === 'undefined') return;
    listenersBound = false;
    window.removeEventListener('online', handleBrowserOnline);
    window.removeEventListener('pagehide', handlePageHide);
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    }
  };

  return {
    online: 0,
    playingNow: 0,
    hasData: false,
    connectionState: 'idle',

    start: () => {
      if (typeof window === 'undefined') return;
      if (activeStarted) {
        if (!ws || ws.readyState === WebSocket.CLOSED) {
          openSocket();
        }
        return;
      }
      activeStarted = true;
      reconnectAttempts = 0;
      bindWindowListeners();
      openSocket();
    },

    stop: () => {
      activeStarted = false;
      clearTimers();
      unbindWindowListeners();
      if (ws) {
        const current = ws;
        ws = null;
        try {
          current.close(1000, 'Stopped');
        } catch {
          // Ignore
        }
      }
      set({ connectionState: 'idle' });
    },

    _setCounts: (online, playingNow) => {
      const safeOnline = Math.max(0, Math.floor(online));
      const safePlaying = Math.min(safeOnline, Math.max(0, Math.floor(playingNow)));
      set({ online: safeOnline, playingNow: safePlaying, hasData: true });
    },
  };
});
