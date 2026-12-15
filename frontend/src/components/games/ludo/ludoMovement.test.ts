import { describe, expect, it } from 'vitest';
import { buildMovementPlans, movementPlanDuration, type ConfirmedMovementEvent } from './ludoMovement';

describe('Ludo confirmed movement plans', () => {
  it('reconstructs synchronized track waypoints and queues capture return after the attacker', () => {
    const event: ConfirmedMovementEvent = {
      event_id: 'move-1', player_id: 'p1', house: 'red', token_index: 0,
      variant: 'six-player', track_length: 60,
      moves: [
        { token_id: 'red:0', player_id: 'p1', house: 'red', token_index: 0, from_progress: 4, to_progress: 7, progress_path: [4, 5, 6, 7], steps: 3 },
        { token_id: 'orange:1', player_id: 'p2', house: 'orange', token_index: 1, from_progress: 24, to_progress: -1, progress_path: [24, -1], steps: 1 },
      ],
      captures: ['orange:1'],
    };
    const plans = buildMovementPlans(event, 'normal');
    expect(plans.map((plan) => plan.tokenId)).toEqual(['red:0', 'orange:1']);
    expect(plans[0].points).toHaveLength(4);
    expect(plans[0].steps).toBe(3);
    expect(plans[0].delayMs).toBe(0);
    expect(plans[1].delayMs).toBeGreaterThan(plans[0].durationMs);
    expect(plans[1].points).toHaveLength(2);
    expect(movementPlanDuration(plans)).toBe(plans[1].delayMs + plans[1].durationMs);
  });

  it('uses the configured animation pace and keeps movement event identity', () => {
    const event: ConfirmedMovementEvent = {
      event_id: 'launch-1', player_id: 'p1', house: 'purple', token_index: 3,
      variant: 'six-player', track_length: 60,
      moves: [{ token_id: 'purple:3', player_id: 'p1', house: 'purple', token_index: 3, from_progress: -1, to_progress: 0, progress_path: [-1, 0], steps: 1 }],
      captures: [],
    };
    const fast = buildMovementPlans(event, 'fast')[0];
    const relaxed = buildMovementPlans(event, 'relaxed')[0];
    expect(fast.eventId).toBe(event.event_id);
    expect(fast.points[0]).not.toEqual(fast.points[1]);
    expect(relaxed.durationMs).toBeGreaterThan(fast.durationMs);
  });
});
