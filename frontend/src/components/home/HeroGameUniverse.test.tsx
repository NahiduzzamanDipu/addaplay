import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { HeroGameUniverse } from './HeroGameUniverse';

describe('HeroGameUniverse', () => {
  it('shows accessible, floating artwork for the featured game families', () => {
    const label = 'Floating Ludo dice, chess pieces, cards, and carrom coins';
    const { container } = render(<HeroGameUniverse label={label} />);
    const artwork = screen.getByRole('img', { name: label });

    expect(artwork.tagName.toLowerCase()).toBe('svg');
    expect(container.querySelector('[data-game-piece="ludo-die"]')).toBeTruthy();
    expect(container.querySelector('[data-game-piece="chess-king"]')).toBeTruthy();
    expect(container.querySelector('[data-game-piece="chess-knight"]')).toBeTruthy();
    expect(container.querySelector('[data-game-piece="color-cards"]')).toBeTruthy();
    expect(container.querySelector('[data-game-piece="carrom-coins"]')).toBeTruthy();
    expect(container.querySelectorAll('[data-game-piece^="ludo-"]')).toHaveLength(5);
    expect(container.querySelector('.hero-feature-art')).toBeNull();
  });
});
