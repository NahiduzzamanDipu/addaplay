import React, { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { usePresenceStore } from './store/usePresenceStore';
import { LandingPage } from './pages/LandingPage';
import { GamesLibraryPage } from './pages/GamesLibraryPage';
import { GameDetailPage } from './pages/GameDetailPage';
import { CreateRoomPage } from './pages/CreateRoomPage';
import { JoinRoomPage } from './pages/JoinRoomPage';
import { RoomGatePage } from './pages/RoomGatePage';
import { LobbyPage } from './pages/LobbyPage';
import { GameArenaPage } from './pages/GameArenaPage';
import { ResultsPage } from './pages/ResultsPage';
import { HowToPlayPage } from './pages/HowToPlayPage';
import { SettingsPage } from './pages/SettingsPage';

export const App: React.FC = () => {
  useEffect(() => {
    usePresenceStore.getState().start();
    return () => {
      usePresenceStore.getState().stop();
    };
  }, []);

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/games" element={<GamesLibraryPage />} />
        <Route path="/games/:slug" element={<GameDetailPage />} />
        <Route path="/create-room" element={<CreateRoomPage />} />
        <Route path="/join-room" element={<JoinRoomPage />} />
        <Route path="/room/:roomCode" element={<RoomGatePage />} />
        <Route path="/room/:roomCode/lobby" element={<LobbyPage />} />
        <Route path="/room/:roomCode/game" element={<GameArenaPage />} />
        <Route path="/room/:roomCode/results" element={<ResultsPage />} />
        <Route path="/how-to-play" element={<HowToPlayPage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
};

export default App;
