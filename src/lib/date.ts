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
