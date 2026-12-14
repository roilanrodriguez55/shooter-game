import { TICK_DT } from './constants.ts';

// Fixed-step accumulator; call the returned tick() from a timer (browser or Node).
export function createTickLoop(step: () => void): () => void {
  let last = performance.now();
  let acc = 0;
  return () => {
    const now = performance.now();
    acc += Math.min((now - last) / 1000, 0.1);
    last = now;
    while (acc >= TICK_DT) {
      step();
      acc -= TICK_DT;
    }
  };
}
