import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { AppShell } from './AppShell';

describe('AppShell live activity placement', () => {
  it('places the single live count strip between navigation and page content', () => {
    const { container } = render(
      <MemoryRouter initialEntries={['/']}>
        <AppShell><div>Home content</div></AppShell>
      </MemoryRouter>
    );
    const header = container.querySelector('header.shell-header');
    const strip = container.querySelector('.activity-strip');
    const main = container.querySelector('main');

    expect(header).toBeTruthy();
    expect(strip).toBeTruthy();
    expect(main).toBeTruthy();
    expect(strip?.previousElementSibling).toBe(header);
    expect(main?.previousElementSibling).toBe(strip);
    expect(container.querySelectorAll('.activity-strip')).toHaveLength(1);
    expect(container.querySelectorAll('[data-testid="activity-online-count"]')).toHaveLength(1);
    expect(container.querySelectorAll('[data-testid="activity-playing-count"]')).toHaveLength(1);
  });
});
