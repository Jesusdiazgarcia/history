export function remainingSeconds(timer, now) {
  if (!timer) return 0;
  const seconds = timer.endsAt == null ? timer.remaining : Math.ceil((timer.endsAt - now) / 1000);
  return Number.isFinite(seconds) ? Math.max(0, Math.min(timer.duration, seconds)) : 0;
}

export function startClock(duration, remaining = duration, now = Date.now()) {
  return { id:crypto.randomUUID(), duration, endsAt:now + remaining * 1000 };
}

export function pauseClock(timer, now = Date.now()) {
  return { id:timer.id, duration:timer.duration, remaining:remainingSeconds(timer, now) };
}

export function clockLabel(seconds) {
  return [Math.floor(seconds/60),seconds%60].map(n=>String(n).padStart(2,'0')).join(':');
}
