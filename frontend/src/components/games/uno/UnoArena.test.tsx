import { describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { UnoArena } from './UnoArena';
import type { UnoCardData } from './UnoCard';
import { usePrefsStore } from '../../../store/usePrefsStore';

const players = [
  { id: 'p1', nickname: 'Dipu', avatar_id: 'tiger', is_host: true, ready: true, connection_status: 'connected' as const, score: 0 },
  { id: 'p2', nickname: 'Nahid', avatar_id: 'cricket', is_host: false, ready: true, connection_status: 'connected' as const, score: 0 },
];

function renderArena(sendAction = vi.fn(), handSize = 3) {
  usePrefsStore.getState().setLanguage('en');
  const hand: UnoCardData[] = [
    { cid: 'red-three', color: 'red', value: '3', playable: true },
    { cid: 'wild-four', color: 'wild', value: 'wild4', playable: true },
    { cid: 'blue-eight', color: 'blue', value: '8', playable: false },
    ...Array.from({ length: Math.max(0, handSize - 3) }, (_, index) => ({
      cid: `blue-${index}`,
      color: index % 2 === 0 ? 'blue' : 'green',
      value: String((index + 1) % 10),
      playable: false,
    })),
  ].slice(0, handSize);
  render(<UnoArena
    publicState={{
      phase: 'PLAYING',
      current_turn_player_id: 'p1',
      direction: 1,
      active_color: 'red',
      top_card: { cid: 'top', color: 'red', value: '5' },
      draw_pile_count: 40,
      hand_counts: { p1: 3, p2: 4 },
      settings: { game_mode: 'classic', sound_enabled: false },
    }}
    privateState={{
      is_my_turn: true,
      is_eliminated: false,
      has_shouted_adda: false,
      hand,
    }}
    players={players}
    you={players[0]}
    timer={null}
    sendAction={sendAction}
  />);
  return sendAction;
}

describe('UNO hand interactions', () => {
  it('plays a legal card with one tap and ignores a rapid duplicate tap', () => {
    const sendAction = renderArena();
    const card = screen.getByRole('button', { name: /red 3, playable/i });
    fireEvent.click(card);
    fireEvent.click(card);
    expect(sendAction).toHaveBeenCalledTimes(1);
    expect(sendAction).toHaveBeenCalledWith('play_card', { card_id: 'red-three' });
    expect(screen.queryByRole('button', { name: /play card/i })).toBeNull();
  });

  it('keeps invalid cards in hand and gives feedback without sending a move', () => {
    const sendAction = renderArena();
    const card = screen.getByRole('button', { name: 'blue 8' });
    fireEvent.click(card);
    expect(sendAction).not.toHaveBeenCalled();
    expect(card.className).toContain('is-invalid');
  });

  it('requires color selection before sending a Wild action', () => {
    const sendAction = renderArena();
    fireEvent.click(screen.getByRole('button', { name: /wild wild4, playable/i }));
    expect(screen.getByRole('dialog')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Blue/ }));
    expect(sendAction).toHaveBeenCalledWith('play_card', { card_id: 'wild-four', chosen_color: 'blue' });
  });

  it('renders the hand counts used for layout validation without dropping cards', () => {
    for (const count of [1, 5, 10, 15, 20, 25]) {
      renderArena(vi.fn(), count);
      const hand = screen.getByRole('group', { name: `Your private hand, ${count} cards` });
      expect(hand.querySelectorAll('.uno-card')).toHaveLength(count);
      expect(new Set(Array.from(hand.querySelectorAll('.uno-card')).map((card) => card.getAttribute('data-card-id'))).size).toBe(count);
      cleanup();
    }
  });
});
