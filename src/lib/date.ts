/**
 * Formats an airing Unix timestamp (in seconds) into a concise Spanish countdown.
 */
export function formatAiringCountdown(airingAtSeconds: number, nowMs = Date.now()): string {
  const deltaSeconds = Math.floor(airingAtSeconds - nowMs / 1000);
  if (deltaSeconds <= 0) {
    return 'En emisión ahora';
  }

  const totalMinutes = Math.floor(deltaSeconds / 60);
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;

  if (days > 0) {
    return `En ${days}d ${hours}h`;
  }
  if (hours > 0) {
    return `En ${hours}h ${minutes}m`;
  }
  return `En ${Math.max(1, minutes)}m`;
}

/**
 * Checks whether a Unix timestamp (seconds) falls on today's date in the user's local timezone.
 */
export function isTimestampTodayLocal(airingAtSeconds: number, now = new Date()): boolean {
  const target = new Date(airingAtSeconds * 1000);
  return (
    target.getFullYear() === now.getFullYear() &&
    target.getMonth() === now.getMonth() &&
    target.getDate() === now.getDate()
  );
}

/**
 * Formats a Unix timestamp (seconds) as local 24h time (e.g. "14:30").
 */
export function formatLocalTime(airingAtSeconds: number): string {
  return new Intl.DateTimeFormat('es-ES', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(airingAtSeconds * 1000));
}
