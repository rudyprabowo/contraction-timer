import {
  Contraction,
  LaborSession,
  PatternEvaluation,
  PatternRule,
  RollingStats,
} from '../types/contraction';

export const MEDICAL_DISCLAIMER =
  'ContractionTimer tracks timing patterns for reference only. It cannot predict the exact time of labor or replace medical advice from your doctor, OB/GYN, or midwife. Always contact your care provider if you have concerns, your water breaks, you notice bleeding, reduced baby movement, or severe pain.';

export function sortContractionsAsc(contractions: Contraction[]): Contraction[] {
  return [...contractions].sort((a, b) => a.startedAt - b.startedAt);
}

export function sortContractionsDesc(contractions: Contraction[]): Contraction[] {
  return [...contractions].sort((a, b) => b.startedAt - a.startedAt);
}

export function getContractionDurationSec(startedAt: number, endedAt: number): number {
  return Math.max(0, Math.round((endedAt - startedAt) / 1000));
}

export function getIntervalSec(current: Contraction, previous: Contraction): number {
  return Math.max(0, Math.round((current.startedAt - previous.startedAt) / 1000));
}

export function getRestSec(current: Contraction, previous: Contraction): number {
  return Math.max(0, Math.round((current.startedAt - previous.endedAt) / 1000));
}

export function getLastHourStats(
  contractions: Contraction[],
  now: number,
  windowMinutes: number = 60
): RollingStats {
  const windowMs = windowMinutes * 60 * 1000;
  const cutoff = now - windowMs;
  const inWindow = sortContractionsAsc(
    contractions.filter((c) => c.startedAt >= cutoff && c.startedAt <= now + 1000)
  );

  const count = inWindow.length;
  if (count === 0) {
    return {
      count: 0,
      avgDurationSec: null,
      avgIntervalSec: null,
      contractionsInWindow: [],
    };
  }

  const totalDuration = inWindow.reduce(
    (sum, c) => sum + getContractionDurationSec(c.startedAt, c.endedAt),
    0
  );
  const avgDurationSec = Math.round(totalDuration / count);

  let avgIntervalSec: number | null = null;
  if (count >= 2) {
    let totalInterval = 0;
    for (let i = 1; i < inWindow.length; i += 1) {
      totalInterval += getIntervalSec(inWindow[i], inWindow[i - 1]);
    }
    avgIntervalSec = Math.round(totalInterval / (count - 1));
  }

  return {
    count,
    avgDurationSec,
    avgIntervalSec,
    contractionsInWindow: inWindow,
  };
}

export function evaluatePattern(
  contractions: Contraction[],
  rule: PatternRule,
  now: number
): PatternEvaluation {
  const stats = getLastHourStats(contractions, now, rule.windowMinutes);
  const { count, avgDurationSec, avgIntervalSec, contractionsInWindow } = stats;

  if (count === 0) {
    return {
      status: 'idle',
      spanMinutes: 0,
      count: 0,
      avgIntervalSec: null,
      avgDurationSec: null,
      intervalMet: false,
      durationMet: false,
      spanMet: false,
      summaryText: `Tracking toward ${rule.label} (${rule.intervalMinutes} min apart, ${formatDurationShort(
        rule.durationSeconds
      )} long, for ${formatWindowMinutes(rule.windowMinutes)}).`,
    };
  }

  const firstStart = contractionsInWindow[0].startedAt;
  const lastStart = contractionsInWindow[contractionsInWindow.length - 1].startedAt;
  const spanMinutes = Math.max(0, Math.round((lastStart - firstStart) / 60000));

  const targetIntervalSec = rule.intervalMinutes * 60;
  const targetSpanMin = rule.windowMinutes * 0.85;

  const intervalMet = avgIntervalSec !== null && avgIntervalSec <= targetIntervalSec;
  const durationMet = avgDurationSec !== null && avgDurationSec >= rule.durationSeconds;
  const spanMet = spanMinutes >= targetSpanMin;

  if (count >= 3 && intervalMet && durationMet && spanMet) {
    return {
      status: 'reached',
      spanMinutes,
      count,
      avgIntervalSec,
      avgDurationSec,
      intervalMet,
      durationMet,
      spanMet,
      summaryText: `Recent contractions match your ${rule.label} pattern. Consider calling your doctor, OB/GYN, or midwife for guidance.`,
    };
  }

  const nearInterval =
    avgIntervalSec !== null && avgIntervalSec <= Math.round(targetIntervalSec * 1.25);
  const nearDuration =
    avgDurationSec !== null && avgDurationSec >= Math.round(rule.durationSeconds * 0.75);

  if (count >= 2 && nearInterval && nearDuration) {
    return {
      status: 'approaching',
      spanMinutes,
      count,
      avgIntervalSec,
      avgDurationSec,
      intervalMet,
      durationMet,
      spanMet,
      summaryText: `Contractions are getting close to your ${rule.label} pattern. Keep timing calmly and prepare to check in with your care provider.`,
    };
  }

  return {
    status: 'tracking',
    spanMinutes,
    count,
    avgIntervalSec,
    avgDurationSec,
    intervalMet,
    durationMet,
    spanMet,
    summaryText: `Logging contractions toward your ${rule.label} pattern. Continue resting between waves.`,
  };
}

export function formatTimer(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  const mm = String(minutes).padStart(2, '0');
  const ss = String(seconds).padStart(2, '0');
  if (hours > 0) {
    return `${hours}:${mm}:${ss}`;
  }
  return `${mm}:${ss}`;
}

export function formatDurationShort(totalSeconds: number): string {
  const safe = Math.max(0, Math.round(totalSeconds));
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  if (minutes === 0) {
    return `${seconds}s`;
  }
  if (seconds === 0) {
    return `${minutes}m`;
  }
  return `${minutes}m ${String(seconds).padStart(2, '0')}s`;
}

export function formatIntervalShort(totalSeconds: number | null): string {
  if (totalSeconds === null) {
    return '—';
  }
  const safe = Math.max(0, Math.round(totalSeconds));
  if (safe >= 3600) {
    const hours = Math.floor(safe / 3600);
    const mins = Math.floor((safe % 3600) / 60);
    return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
  }
  return formatDurationShort(safe);
}

export function formatWindowMinutes(minutes: number): string {
  if (minutes % 60 === 0) {
    const hrs = minutes / 60;
    return hrs === 1 ? '1 hour' : `${hrs} hours`;
  }
  return `${minutes} min`;
}

export function formatClockTime(epochMs: number): string {
  const d = new Date(epochMs);
  const hours = d.getHours();
  const minutes = String(d.getMinutes()).padStart(2, '0');
  const suffix = hours >= 12 ? 'PM' : 'AM';
  const hour12 = hours % 12 === 0 ? 12 : hours % 12;
  return `${hour12}:${minutes} ${suffix}`;
}

export function formatDateTime(epochMs: number): string {
  const d = new Date(epochMs);
  const month = d.toLocaleString('en-US', { month: 'short' });
  const day = d.getDate();
  return `${month} ${day}, ${formatClockTime(epochMs)}`;
}

export function buildTextSummary(
  session: LaborSession,
  scope: 'last_hour' | 'full',
  rule: PatternRule,
  now: number
): string {
  const windowMinutes = rule.windowMinutes;
  const stats = getLastHourStats(session.contractions, now, windowMinutes);
  const pattern = evaluatePattern(session.contractions, rule, now);
  const list =
    scope === 'last_hour'
      ? stats.contractionsInWindow
      : sortContractionsAsc(session.contractions);

  const scopeLabel =
    scope === 'last_hour' ? `Last ${formatWindowMinutes(windowMinutes)}` : 'Full Session';

  const lines: string[] = [
    `ContractionTimer Summary — ${scopeLabel}`,
    `Session: ${session.name}`,
    `Generated: ${formatDateTime(now)}`,
  ];

  if (session.waterBrokeAt) {
    lines.push(`Water broke logged: ${formatDateTime(session.waterBrokeAt)}`);
  }

  lines.push('');
  lines.push(`Pattern Rule: ${rule.label} (${rule.intervalMinutes}m apart / ${formatDurationShort(rule.durationSeconds)} long / ${formatWindowMinutes(rule.windowMinutes)})`);
  lines.push(`Status: ${pattern.status.toUpperCase()} — ${pattern.summaryText}`);
  lines.push('');

  const avgDurText = stats.avgDurationSec !== null ? formatDurationShort(stats.avgDurationSec) : '—';
  const avgIntText = formatIntervalShort(stats.avgIntervalSec);
  lines.push(`Last ${formatWindowMinutes(windowMinutes)} Stats:`);
  lines.push(`- Contractions: ${stats.count}`);
  lines.push(`- Average duration: ${avgDurText}`);
  lines.push(`- Average interval (start to start): ${avgIntText}`);
  lines.push('');

  lines.push(`Logged Contractions (${list.length}):`);
  if (list.length === 0) {
    lines.push('No contractions logged in this timeframe.');
  } else {
    list.forEach((c, idx) => {
      const duration = formatDurationShort(getContractionDurationSec(c.startedAt, c.endedAt));
      const interval = idx === 0 ? '—' : formatIntervalShort(getIntervalSec(c, list[idx - 1]));
      const extras: string[] = [];
      if (c.intensity) {
        extras.push(c.intensity.charAt(0).toUpperCase() + c.intensity.slice(1));
      }
      if (c.note && c.note.trim().length > 0) {
        extras.push(`"${c.note.trim()}"`);
      }
      const extraText = extras.length > 0 ? ` | ${extras.join(' — ')}` : '';
      lines.push(
        `${idx + 1}. ${formatClockTime(c.startedAt)} | Duration: ${duration} | Interval: ${interval}${extraText}`
      );
    });
  }

  lines.push('');
  lines.push('Note: ' + MEDICAL_DISCLAIMER);

  return lines.join('\n');
}
