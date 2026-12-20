import { describe, expect, it } from 'vitest';
import { Contraction, LaborSession, PATTERN_PRESETS } from '../types/contraction';
import {
  buildTextSummary,
  evaluatePattern,
  formatDurationShort,
  formatIntervalShort,
  formatTimer,
  getContractionDurationSec,
  getIntervalSec,
  getLastHourStats,
} from './contractionMath';

const MIN = 60 * 1000;
const SEC = 1000;

function makeContraction(
  id: string,
  startMs: number,
  durationSec: number,
  extra?: Partial<Contraction>
): Contraction {
  return {
    id,
    startedAt: startMs,
    endedAt: startMs + durationSec * SEC,
    ...extra,
  };
}

describe('contractionMath', () => {
  it('computes non-negative duration and start-to-start interval', () => {
    const base = Date.UTC(2026, 11, 20, 10, 0, 0);
    const c1 = makeContraction('1', base, 60);
    const c2 = makeContraction('2', base + 5 * MIN, 65);

    expect(getContractionDurationSec(c1.startedAt, c1.endedAt)).toBe(60);
    expect(getContractionDurationSec(c1.endedAt, c1.startedAt)).toBe(0);
    expect(getIntervalSec(c2, c1)).toBe(300);
  });

  it('handles empty and single contraction rolling stats', () => {
    const now = Date.UTC(2026, 11, 20, 11, 0, 0);
    expect(getLastHourStats([], now)).toEqual({
      count: 0,
      avgDurationSec: null,
      avgIntervalSec: null,
      contractionsInWindow: [],
    });

    const single = [makeContraction('1', now - 10 * MIN, 45)];
    const stats = getLastHourStats(single, now);
    expect(stats.count).toBe(1);
    expect(stats.avgDurationSec).toBe(45);
    expect(stats.avgIntervalSec).toBeNull();
  });

  it('sorts unsorted contractions and filters to last hour', () => {
    const now = Date.UTC(2026, 11, 20, 12, 0, 0);
    const list = [
      makeContraction('old', now - 90 * MIN, 50),
      makeContraction('c2', now - 10 * MIN, 60),
      makeContraction('c1', now - 15 * MIN, 50),
      makeContraction('c3', now - 5 * MIN, 70),
    ];

    const stats = getLastHourStats(list, now, 60);
    expect(stats.count).toBe(3);
    expect(stats.contractionsInWindow.map((c) => c.id)).toEqual(['c1', 'c2', 'c3']);
    expect(stats.avgDurationSec).toBe(60);
    expect(stats.avgIntervalSec).toBe(300);
  });

  it('evaluates idle, tracking, approaching, and reached for 5-1-1', () => {
    const now = Date.UTC(2026, 11, 20, 12, 0, 0);
    const rule = PATTERN_PRESETS['5-1-1'];

    expect(evaluatePattern([], rule, now).status).toBe('idle');

    const tracking = [makeContraction('1', now - 20 * MIN, 40)];
    expect(evaluatePattern(tracking, rule, now).status).toBe('tracking');

    const approaching = [
      makeContraction('1', now - 24 * MIN, 50),
      makeContraction('2', now - 18 * MIN, 50),
      makeContraction('3', now - 12 * MIN, 50),
      makeContraction('4', now - 6 * MIN, 50),
    ];
    const apprEval = evaluatePattern(approaching, rule, now);
    expect(apprEval.status).toBe('approaching');
    expect(apprEval.spanMet).toBe(false);

    const reached: Contraction[] = [];
    for (let i = 0; i < 12; i += 1) {
      reached.push(makeContraction(`r${i}`, now - 56 * MIN + i * 5 * MIN, 65));
    }
    const reachEval = evaluatePattern(reached, rule, now);
    expect(reachEval.status).toBe('reached');
    expect(reachEval.intervalMet).toBe(true);
    expect(reachEval.durationMet).toBe(true);
    expect(reachEval.spanMet).toBe(true);
  });

  it('supports 4-1-1 and 3-1-1 custom thresholds', () => {
    const now = Date.UTC(2026, 11, 20, 12, 0, 0);
    const list: Contraction[] = [];
    for (let i = 0; i < 14; i += 1) {
      list.push(makeContraction(`c${i}`, now - 55 * MIN + i * 4 * MIN, 62));
    }

    expect(evaluatePattern(list, PATTERN_PRESETS['4-1-1'], now).status).toBe('reached');
    expect(evaluatePattern(list, PATTERN_PRESETS['3-1-1'], now).status).not.toBe('reached');
  });

  it('formats timers, durations, and intervals clearly', () => {
    expect(formatTimer(0)).toBe('00:00');
    expect(formatTimer(65)).toBe('01:05');
    expect(formatTimer(3661)).toBe('1:01:01');
    expect(formatDurationShort(48)).toBe('48s');
    expect(formatDurationShort(60)).toBe('1m');
    expect(formatDurationShort(65)).toBe('1m 05s');
    expect(formatIntervalShort(null)).toBe('—');
    expect(formatIntervalShort(270)).toBe('4m 30s');
    expect(formatIntervalShort(3900)).toBe('1h 5m');
  });

  it('builds readable text summaries with water broke and disclaimer', () => {
    const now = Date.UTC(2026, 11, 20, 12, 0, 0);
    const session: LaborSession = {
      id: 's1',
      name: 'Session 1',
      createdAt: now - 60 * MIN,
      waterBrokeAt: now - 40 * MIN,
      contractions: [
        makeContraction('1', now - 15 * MIN, 58, { intensity: 'moderate' }),
        makeContraction('2', now - 10 * MIN, 64, { intensity: 'strong', note: 'Felt in lower back' }),
      ],
    };

    const text = buildTextSummary(session, 'last_hour', PATTERN_PRESETS['5-1-1'], now);
    expect(text).toContain('ContractionTimer Summary — Last 1 hour');
    expect(text).toContain('Water broke logged:');
    expect(text).toContain('Moderate');
    expect(text).toContain('Felt in lower back');
    expect(text).toContain('cannot predict the exact time of labor');
    expect(text).toContain('58s');
    expect(text).toContain('1m 04s');
    expect(text).toContain('5m');
  });
});
