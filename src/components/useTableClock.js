import { useEffect, useState } from 'react';
import { remainingSeconds } from '../utils/tableClock';

// Se calcula desde el vencimiento, incluso si el navegador suspendió los intervalos.
export function useTableClock(timer, fallback = 0) {
  const [now, setNow] = useState(Date.now);
  const running = !!timer?.endsAt && now < timer.endsAt;
  useEffect(() => {
    if (!running) return;
    const tick = () => setNow(Date.now());
    const handle = setInterval(tick, 500);
    document.addEventListener('visibilitychange',tick);
    window.addEventListener('pageshow',tick);
    return () => {
      clearInterval(handle);
      document.removeEventListener('visibilitychange',tick);
      window.removeEventListener('pageshow',tick);
    };
  }, [running, timer?.id]);
  return timer ? remainingSeconds(timer,now) : fallback;
}
