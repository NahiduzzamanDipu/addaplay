import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { GuessTheSpyArena } from './components/games/guess-the-spy/GuessTheSpyArena';
import { translate } from './i18n/translations';
import { usePrefsStore } from './store/usePrefsStore';

describe('AddaPlay Frontend Core', () => {
  it('defaults to Bangla language and allows switching to English', () => {
    expect(usePrefsStore.getState().language).toBe('bn');
    expect(translate('bn', 'heroTitle')).toContain('তোমার আড্ডা');
    expect(translate('en', 'heroTitle')).toBe('Your Adda. Your People. Endless Games.');
  });

  it('hides secret spy word behind privacy shield until player taps peek', () => {
    usePrefsStore.getState().setLanguage('bn');
    const sendAction = vi.fn();
    render(
      <GuessTheSpyArena
        publicState={{
          phase: 'SECRET_REVEAL',
          round_number: 1,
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
          { id: 'p2', nickname: 'Tania', avatar_id: 'lotus', is_host: false, ready: true, connection_status: 'connected', score: 0 },
          { id: 'p3', nickname: 'Nabil', avatar_id: 'cricket', is_host: false, ready: true, connection_status: 'connected', score: 0 },
        ]}
        you={{ id: 'p1', nickname: 'Dipu', avatar_id: 'tiger', is_host: true, ready: true, connection_status: 'connected', score: 0 }}
        timer={null}
        sendAction={sendAction}
      />
    );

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
});
