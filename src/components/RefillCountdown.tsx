import React, { useEffect, useRef, useState } from "react";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

/** One `/api/user/credit` response. `receivedAt` is when it arrived, so a wrong browser clock can't skew the time left. */
export interface RefillInfo {
  refillTo: number;
  refillInMs: number;
  receivedAt: number;
}

interface CountdownProps {
  refill: RefillInfo;
  onElapsed: () => void;
  className?: string;
}

// A place can show the countdown more than once (desktop and mobile), but each response fetches again only once.
const elapsed = new WeakSet<RefillInfo>();

const timeLeft = (refill: RefillInfo) => refill.refillInMs - (Date.now() - refill.receivedAt);
const nextDelay = (ms: number) => (ms > 0 ? ms % MINUTE || MINUTE : 0);
const label = (ms: number) =>
  ms >= HOUR ? `Refills in ${Math.floor(ms / HOUR)}h` : `Refills in ${Math.max(1, Math.ceil(ms / MINUTE))}m`;

const Countdown: React.FC<CountdownProps> = ({ refill, onElapsed, className }) => {
  const [left, setLeft] = useState(() => timeLeft(refill));
  const latestOnElapsed = useRef(onElapsed);

  useEffect(() => {
    latestOnElapsed.current = onElapsed;
  });

  useEffect(() => {
    let timer: number | undefined;
    const step = () => {
      const now = timeLeft(refill);
      setLeft(now);
      if (now > 0) {
        timer = window.setTimeout(step, nextDelay(now));
      } else if (!elapsed.has(refill)) {
        elapsed.add(refill);
        latestOnElapsed.current();
      }
    };
    timer = window.setTimeout(step, nextDelay(timeLeft(refill)));
    return () => window.clearTimeout(timer);
  }, [refill]);

  return <span className={className}>{label(left)}</span>;
};

/** Time to the next refill. Shows only while the balance is below the refill ceiling. */
const RefillCountdown: React.FC<Omit<CountdownProps, "refill"> & {
  credits: number | null;
  refill: RefillInfo | null;
}> = ({ credits, refill, ...rest }) =>
  refill && credits !== null && credits < refill.refillTo
    ? <Countdown key={refill.receivedAt} refill={refill} {...rest} />
    : null;

export default RefillCountdown;
