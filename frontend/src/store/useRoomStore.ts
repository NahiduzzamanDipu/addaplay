import { create } from 'zustand';
import type {
  ActiveTimerInfo,
  GameEventToast,
  ReactionBurst,
  RoomPlayer,
  RoomSummary,
} from '../types';
import { clearRoomSession, getOrCreateClientId, getRoomSession } from '../lib/session';
import { soundEngine } from '../lib/sound';

export type SocketConnectionState = 'idle' | 'connecting' | 'connected' | 'reconnecting' | 'closed';

interface RoomErrorBanner {
  code: string;
  message_en: string;
  message_bn: string;
}

interface RoomStoreState {
  roomCode: string | null;
  connectionState: SocketConnectionState;
  room: RoomSummary | null;
  players: RoomPlayer[];
  you: RoomPlayer | null;
  gamePublic: Record<string, unknown> | null;
  gamePrivate: Record<string, unknown> | null;
  timer: ActiveTimerInfo | null;
  results: Record<string, unknown> | null;
  countdownSeconds: number | null;
  kickedReason: string | null;
  closedReason: string | null;
  errorBanner: RoomErrorBanner | null;
  toasts: GameEventToast[];
  reactions: ReactionBurst[];

  connect: (roomCode: string) => void;
  disconnect: () => void;
  clearError: () => void;
  dismissToast: (id: string) => void;
  send: (type: string, payload?: Record<string, unknown>) => void;
  sendGameAction: (action: string, data?: Record<string, unknown>) => void;
  sendReaction: (emoji: string) => void;
}

let activeWs: WebSocket | null = null;
let heartbeatTimer: number | null = null;
let reconnectTimer: number | null = null;
let reconnectAttempts = 0;
let manualClose = false;
let currentTargetCode: string | null = null;

function stopTimers(): void {
  if (heartbeatTimer !== null) {
    window.clearInterval(heartbeatTimer);
    heartbeatTimer = null;
  }
  if (reconnectTimer !== null) {
    window.clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
}

function buildWsUrl(roomCode: string): string {
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}/ws/rooms/${encodeURIComponent(roomCode)}`;
}

export const useRoomStore = create<RoomStoreState>((set, get) => {
  const pushToast = (kind: string, text_en: string, text_bn: string) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    set((s) => ({ toasts: [...s.toasts.slice(-3), { id, kind, text_en, text_bn }] }));
    window.setTimeout(() => {
      set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
    }, 4500);
  };

  const openSocket = (code: string) => {
    const session = getRoomSession(code);
    if (!session) {
      set({ connectionState: 'closed', roomCode: code });
      return;
    }

    stopTimers();
    if (activeWs && (activeWs.readyState === WebSocket.OPEN || activeWs.readyState === WebSocket.CONNECTING)) {
      activeWs.close();
    }

    manualClose = false;
    currentTargetCode = code;
    set({
      roomCode: code,
      connectionState: reconnectAttempts > 0 ? 'reconnecting' : 'connecting',
      kickedReason: null,
      closedReason: null,
    });

    const ws = new WebSocket(buildWsUrl(code));
    activeWs = ws;

    ws.onopen = () => {
      if (activeWs !== ws) return;
      // Send room session token + anonymous client_id in the first WS message instead of URL query string
      ws.send(
        JSON.stringify({
          type: 'auth',
          payload: { token: session.sessionToken, client_id: getOrCreateClientId() },
        })
      );
      reconnectAttempts = 0;
      set({ connectionState: 'connected', errorBanner: null });
      heartbeatTimer = window.setInterval(() => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'ping', payload: {} }));
        }
      }, 15000);
    };

    ws.onmessage = (event) => {
      if (activeWs !== ws) return;
      let msg: { type: string; payload: Record<string, unknown> };
      try {
        msg = JSON.parse(event.data);
      } catch {
        return;
      }

      const payload = msg.payload || {};

      switch (msg.type) {
        case 'state_sync': {
          const room = (payload.room as RoomSummary) || null;
          const players = (payload.players as RoomPlayer[]) || [];
          const you = (payload.you as RoomPlayer) || null;
          const prevStatus = get().room?.status;
          if (room?.status === 'results' && prevStatus !== 'results') {
            soundEngine.victory();
          }
          set({
            room,
            players,
            you,
            gamePublic: (payload.game_public as Record<string, unknown>) || null,
            gamePrivate: (payload.game_private as Record<string, unknown>) || null,
            timer: room?.timer || null,
            results: (payload.results as Record<string, unknown>) || null,
            countdownSeconds: room?.status === 'countdown' ? get().countdownSeconds : null,
          });
          break;
        }
        case 'lobby_updated': {
          const prevCount = get().players.length;
          const nextPlayers = (payload.players as RoomPlayer[]) || [];
          if (nextPlayers.length > prevCount && prevCount > 0) {
            soundEngine.join();
          }
          const myId = get().you?.id || session.playerId;
          const me = nextPlayers.find((p) => p.id === myId) || get().you;
          const room = (payload.room as RoomSummary) || get().room;
          set({
            room,
            players: nextPlayers,
            you: me || null,
            timer: room?.timer || get().timer,
          });
          break;
        }
        case 'countdown_tick': {
          const sec = Number(payload.seconds_remaining || 0);
          soundEngine.countdownTick(sec === 1);
          set({ countdownSeconds: sec });
          break;
        }
        case 'game_state_updated': {
          const events = (payload.events as Array<{ kind: string; text_en: string; text_bn: string }>) || [];
          events.forEach((ev) => {
            pushToast(ev.kind, ev.text_en, ev.text_bn);
            if (ev.kind === 'elimination' || ev.kind === 'spy_caught_last_guess') {
              soundEngine.elimination();
            } else if (ev.kind === 'superlative_crown' || ev.kind === 'round_reveal') {
              soundEngine.victory();
            }
          });
          set({
            gamePublic: (payload.public as Record<string, unknown>) || null,
            gamePrivate: (payload.private as Record<string, unknown>) || null,
            timer: (payload.timer as ActiveTimerInfo) || null,
          });
          break;
        }
        case 'timer_sync': {
          set({ timer: (payload.timer as ActiveTimerInfo) || null });
          break;
        }
        case 'player_status_changed': {
          const pid = String(payload.player_id || '');
          const status = payload.connection_status as RoomPlayer['connection_status'];
          set((s) => ({
            players: s.players.map((p) => (p.id === pid ? { ...p, connection_status: status } : p)),
          }));
          break;
        }
        case 'host_transferred': {
          const newHostNick = String(payload.new_host_nickname || 'Player');
          pushToast(
            'host_transfer',
            `${newHostNick} is now the Room Host!`,
            `${newHostNick} এখন রুমের নতুন হোস্ট!`
          );
          break;
        }
        case 'player_kicked': {
          manualClose = true;
          clearRoomSession(code);
          set({
            kickedReason: String(payload.reason || 'Removed by host'),
            connectionState: 'closed',
          });
          break;
        }
        case 'room_closed': {
          manualClose = true;
          clearRoomSession(code);
          set({
            closedReason: String(payload.reason || 'Room closed'),
            connectionState: 'closed',
          });
          break;
        }
        case 'reaction_burst': {
          const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
          const burst: ReactionBurst = {
            id,
            player_id: String(payload.player_id || ''),
            nickname: String(payload.nickname || ''),
            emoji: String(payload.emoji || '🔥'),
          };
          set((s) => ({ reactions: [...s.reactions.slice(-10), burst] }));
          window.setTimeout(() => {
            set((s) => ({ reactions: s.reactions.filter((r) => r.id !== id) }));
          }, 2600);
          break;
        }
        case 'error': {
          const errCode = String(payload.code || 'ERROR');
          if (errCode === 'INVALID_SESSION' || errCode === 'ROOM_NOT_FOUND' || errCode === 'UNAUTHORIZED') {
            manualClose = true;
            clearRoomSession(code);
          }
          set({
            errorBanner: {
              code: errCode,
              message_en: String(payload.message_en || 'Action failed'),
              message_bn: String(payload.message_bn || payload.message_en || 'কাজটি সম্পন্ন হয়নি'),
            },
          });
          window.setTimeout(() => {
            set((s) => (s.errorBanner?.code === errCode ? { errorBanner: null } : s));
          }, 5000);
          break;
        }
        default:
          break;
      }
    };

    ws.onclose = (ev) => {
      if (activeWs !== ws) return;
      stopTimers();
      if (manualClose || ev.code === 4001 || ev.code === 4003 || ev.code === 1000) {
        set({ connectionState: 'closed' });
        return;
      }
      // Exponential backoff reconnect
      reconnectAttempts += 1;
      const delay = Math.min(8000, 600 * Math.pow(1.6, reconnectAttempts));
      set({ connectionState: 'reconnecting' });
      reconnectTimer = window.setTimeout(() => {
        if (!manualClose && currentTargetCode === code) {
          openSocket(code);
        }
      }, delay);
    };
  };

  return {
    roomCode: null,
    connectionState: 'idle',
    room: null,
    players: [],
    you: null,
    gamePublic: null,
    gamePrivate: null,
    timer: null,
    results: null,
    countdownSeconds: null,
    kickedReason: null,
    closedReason: null,
    errorBanner: null,
    toasts: [],
    reactions: [],

    connect: (roomCode: string) => {
      const normalized = roomCode.trim().toUpperCase();
      if (
        currentTargetCode === normalized &&
        activeWs &&
        (activeWs.readyState === WebSocket.OPEN || activeWs.readyState === WebSocket.CONNECTING)
      ) {
        return;
      }
      reconnectAttempts = 0;
      openSocket(normalized);
    },

    disconnect: () => {
      manualClose = true;
      currentTargetCode = null;
      stopTimers();
      if (activeWs) {
        activeWs.close(1000, 'Client disconnect');
        activeWs = null;
      }
      set({
        roomCode: null,
        connectionState: 'idle',
        room: null,
        players: [],
        you: null,
        gamePublic: null,
        gamePrivate: null,
        timer: null,
        results: null,
        countdownSeconds: null,
      });
    },

    clearError: () => set({ errorBanner: null }),
    dismissToast: (id: string) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),

    send: (type: string, payload: Record<string, unknown> = {}) => {
      if (!activeWs || activeWs.readyState !== WebSocket.OPEN) {
        set({
          errorBanner: {
            code: 'OFFLINE',
            message_en: 'Connection lost. Reconnecting to room...',
            message_bn: 'সংযোগ বিচ্ছিন্ন হয়েছে। আবার যুক্ত হচ্ছে...',
          },
        });
        return;
      }
      activeWs.send(
        JSON.stringify({
          type,
          request_id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          payload,
        })
      );
    },

    sendGameAction: (action: string, data: Record<string, unknown> = {}) => {
      get().send('game_action', { action, data });
    },

    sendReaction: (emoji: string) => {
      soundEngine.pop();
      get().send('send_reaction', { emoji });
    },
  };
});
