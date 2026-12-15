/**
 * Formats community activity counts into compact display notation:
 * 0 -> "0", 20 -> "20", 245 -> "245", 1200 -> "1.2K",
 * 10000 -> "10K", 125000 -> "125K", 1000000 -> "1M".
 */
export function formatCompactCount(rawValue: number): string {
  if (!Number.isFinite(rawValue) || rawValue <= 0) {
    return '0';
  }
  const value = Math.floor(rawValue);
  if (value < 1000) {
    return String(value);
  }

  const units: Array<{ threshold: number; suffix: string }> = [
    { threshold: 1_000_000_000, suffix: 'B' },
    { threshold: 1_000_000, suffix: 'M' },
    { threshold: 1_000, suffix: 'K' },
  ];

  for (let i = 0; i < units.length; i += 1) {
    const { threshold, suffix } = units[i];
    if (value >= threshold) {
      const scaled = value / threshold;
      if (scaled < 10) {
        const rounded = Math.round(scaled * 10) / 10;
        if (rounded >= 10) {
          return `10${suffix}`;
        }
        return Number.isInteger(rounded) ? `${rounded}${suffix}` : `${rounded.toFixed(1)}${suffix}`;
      }
      const roundedWhole = Math.round(scaled);
      if (roundedWhole >= 1000 && i > 0) {
        return `1${units[i - 1].suffix}`;
      }
      return `${roundedWhole}${suffix}`;
    }
  }

  return String(value);
}
