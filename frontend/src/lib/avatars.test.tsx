import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { GameArtwork } from './avatars';

const gameIds = [
  'ludo', 'uno', 'snakes_and_ladders', 'housie_bingo', 'draw_and_guess', 'charades',
  'guess_the_spy', 'killer_killer', 'chor_police', 'pass_the_bomb', 'gk_quiz',
  'truth_or_dare', 'most_likely_to',
];

describe('Aurora Play game artwork', () => {
  it('renders a distinct, accessible, game-specific cover for every game', () => {
    render(<div>{gameIds.map((gameId) => <GameArtwork key={gameId} gameId={gameId} />)}</div>);
    const covers = screen.getAllByRole('img');
    expect(covers).toHaveLength(gameIds.length);
    expect(covers.map((cover) => cover.getAttribute('data-game-id'))).toEqual(gameIds);
    expect(new Set(covers.map((cover) => cover.getAttribute('aria-label'))).size).toBe(gameIds.length);
  });
});
