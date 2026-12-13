import React, { useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api } from '../lib/api';
import { clearRoomSession, getRoomSession } from '../lib/session';

export const RoomGatePage: React.FC = () => {
  const { roomCode = '' } = useParams<{ roomCode: string }>();
  const navigate = useNavigate();

  useEffect(() => {
    const code = roomCode.trim().toUpperCase();
    const session = getRoomSession(code);
    if (!session) {
      navigate(`/join-room?code=${encodeURIComponent(code)}`, { replace: true });
      return;
    }

    api
      .getSessionState(code, session.sessionToken)
      .then((res) => {
        const room = res.room as { status?: string } | undefined;
        if (room?.status === 'in_game') {
          navigate(`/room/${code}/game`, { replace: true });
        } else if (room?.status === 'results') {
          navigate(`/room/${code}/results`, { replace: true });
        } else {
          navigate(`/room/${code}/lobby`, { replace: true });
        }
      })
      .catch(() => {
        clearRoomSession(code);
        navigate(`/join-room?code=${encodeURIComponent(code)}`, { replace: true });
      });
  }, [roomCode, navigate]);

  return (
    <div className="min-h-dvh flex items-center justify-center">
      <div className="h-10 w-10 animate-spin rounded-full border-4 border-violet-500 border-t-transparent" />
    </div>
  );
};
