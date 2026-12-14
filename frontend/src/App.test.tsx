import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { GuessTheSpyArena } from './components/games/guess-the-spy/GuessTheSpyArena';
import { LudoArena } from './components/games/ludo/LudoArena';
import { KillerKillerArena } from './components/games/killer-killer/KillerKillerArena';
import { CreateRoomPage } from './pages/CreateRoomPage';
import { AVATARS } from './lib/avatars';
import { translate } from './i18n/translations';
import { usePrefsStore } from './store/usePrefsStore';

describe('AddaPlay Frontend Core', () => {
  it('provides 25 unique avatars for full 25-player rooms', () => {
    expect(AVATARS).toHaveLength(25);
    expect(new Set(AVATARS.map((a) => a.id)).size).toBe(25);
  });

  it('defaults to Bangla language and allows switching to English', () => {
    expect(usePrefsStore.getState().language).toBe('bn');
    expect(translate('bn', 'heroTitle')).toContain('তোমার আড্ডা');
    expect(translate('en', 'heroTitle')).toBe('Your Adda. Your People. Endless Games.');
  });

  it('hides secret spy word behind privacy shield until player taps peek and shows spy count', () => {
    usePrefsStore.getState().setLanguage('bn');
    const sendAction = vi.fn();
    render(
      <GuessTheSpyArena
        publicState={{
          phase: 'SECRET_REVEAL',
          round_number: 1,
          spy_count_total: 3,
          category_en: 'Bangladeshi Fruits',
          category_bn: 'দেশি ফল',
          alive_ids: ['p1', 'p2', 'p3'],
          confirmed_word_ids: [],
          hints: [],
          vote_candidates: [],
          voted_ids: [],
          tied_ids: [],
          ready_to_vote_ids: [],
        }}
        privateState={{
          role: 'spy',
          is_spy: true,
          word_en: 'Jackfruit',
          word_bn: 'কাঁঠাল',
          category_en: 'Bangladeshi Fruits',
          category_bn: 'দেশি ফল',
          is_alive: true,
          has_confirmed_word: false,
        }}
        players={[
          { id: 'p1', nickname: 'Dipu', avatar_id: 'tiger', is_host: true, ready: true, connection_status: 'connected', score: 0 },
          { id: 'p2', nickname: 'Nahid', avatar_id: 'cricket', is_host: false, ready: true, connection_status: 'connected', score: 0 },
          { id: 'p3', nickname: 'Anisha', avatar_id: 'lotus', is_host: false, ready: true, connection_status: 'connected', score: 0 },
        ]}
        you={{ id: 'p1', nickname: 'Dipu', avatar_id: 'tiger', is_host: true, ready: true, connection_status: 'connected', score: 0 }}
        timer={null}
        sendAction={sendAction}
      />
    );

    // Displays active spy count in header
    expect(screen.getByText(/3 জন স্পাই/)).toBeTruthy();

    // Privacy shield active initially: secret word MUST NOT be visible!
    expect(screen.queryByText('কাঁঠাল')).toBeNull();
    expect(screen.queryByText('Jackfruit')).toBeNull();

    // Tap to peek reveals Spy word and Spy dossier badge in Bangla
    const peekButtons = screen.getAllByText(/গোপন কার্ড দেখতে ট্যাপ করুন/i);
    fireEvent.click(peekButtons[0]);
    expect(screen.getByText('কাঁঠাল')).toBeTruthy();
    expect(screen.getByText(/গোপন মিশন/i)).toBeTruthy();

    // Confirm word sends action and re-hides card
    fireEvent.click(screen.getByText(/শব্দ মনে রেখেছি/i));
    expect(sendAction).toHaveBeenCalledWith('confirm_word');
  });

  it('allows host to configure up to 25 players and choose 1, 2, or 3 spies on Create Room', () => {
    usePrefsStore.getState().setLanguage('bn');
    render(
      <MemoryRouter initialEntries={['/create-room?game=guess_the_spy']}>
        <CreateRoomPage />
      </MemoryRouter>
    );

    const slider = screen.getByLabelText(/সর্বোচ্চ খেলোয়াড়/i) as HTMLInputElement;
    expect(slider.max).toBe('25');
    expect(slider.value).toBe('25');

    // Host can tap 1, 2, or 3 spy buttons freely
    const spy3Btn = screen.getByRole('button', { name: /3 জন/i });
    fireEvent.click(spy3Btn);
    expect(screen.getByText('3 জন স্পাই')).toBeTruthy();

    const spy2Btn = screen.getByRole('button', { name: /2 জন/i });
    fireEvent.click(spy2Btn);
    expect(screen.getByText('2 জন স্পাই')).toBeTruthy();
  });

  it('renders Ludo Adda board and lets active player roll dice', () => {
    usePrefsStore.getState().setLanguage('bn');
    const sendAction = vi.fn();
    render(
      <LudoArena
        publicState={{
          step: 'ROLL',
          is_team_mode: false,
          active_houses: ['red', 'yellow'],
          houses: { red: ['p1'], yellow: ['p2'] },
          current_house: 'red',
          current_player_id: 'p1',
          tokens: { red: [-1, -1, -1, -1], yellow: [-1, -1, -1, -1] },
          finished_counts: { red: 0, yellow: 0 },
          tokens_to_win: 2,
          last_dice: null,
          movable_indices: [],
          last_action_en: 'Roll!',
          last_action_bn: 'ছক্কা চালো!',
        }}
        privateState={{ my_house: 'red', is_my_turn: true, can_roll: true, can_move: false }}
        players={[
          { id: 'p1', nickname: 'Dipu', avatar_id: 'tiger', is_host: true, ready: true, connection_status: 'connected', score: 0 },
          { id: 'p2', nickname: 'Nahid', avatar_id: 'cricket', is_host: false, ready: true, connection_status: 'connected', score: 0 },
        ]}
        you={{ id: 'p1', nickname: 'Dipu', avatar_id: 'tiger', is_host: true, ready: true, connection_status: 'connected', score: 0 }}
        timer={null}
        sendAction={sendAction}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /ছক্কা চালুন!/i }));
    expect(sendAction).toHaveBeenCalledWith('roll_dice');
  });

  it('renders Killer Killer hunt actions for citizens', () => {
    usePrefsStore.getState().setLanguage('bn');
    const sendAction = vi.fn();
    render(
      <KillerKillerArena
        publicState={{
          phase: 'HUNT_ACTIVE',
          killer_count_total: 2,
          caught_killer_ids: [],
          alive_ids: ['p1', 'p2', 'p3', 'p4'],
          killed_ids: [],
          confirmed_ids: ['p1', 'p2', 'p3', 'p4'],
          log: [],
        }}
        privateState={{
          role: 'citizen',
          is_alive: true,
          has_confirmed: true,
          accusations_left: 1,
          fellow_killer_ids: [],
        }}
        players={[
          { id: 'p1', nickname: 'Dipu', avatar_id: 'tiger', is_host: true, ready: true, connection_status: 'connected', score: 0 },
          { id: 'p2', nickname: 'Nahid', avatar_id: 'cricket', is_host: false, ready: true, connection_status: 'connected', score: 0 },
          { id: 'p3', nickname: 'Anisha', avatar_id: 'lotus', is_host: false, ready: true, connection_status: 'connected', score: 0 },
          { id: 'p4', nickname: 'Farah', avatar_id: 'mango', is_host: false, ready: true, connection_status: 'connected', score: 0 },
        ]}
        you={{ id: 'p1', nickname: 'Dipu', avatar_id: 'tiger', is_host: true, ready: true, connection_status: 'connected', score: 0 }}
        timer={null}
        sendAction={sendAction}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /আমি কিল হয়েছি!/i }));
    expect(sendAction).toHaveBeenCalledWith('report_killed');
  });
});
