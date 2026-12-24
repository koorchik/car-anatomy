// The worker of the laps against the clock: the runs off the page's thread (attack-job.ts), each lap sent as it is ready.

import { serveAttack, type AttackAnswer, type AttackMessage } from './attack-job.ts';

const scope = self as unknown as { onmessage: ((e: MessageEvent<AttackMessage>) => void) | null; postMessage(answer: AttackAnswer): void };
const hear = serveAttack((answer) => scope.postMessage(answer));

scope.onmessage = ({ data }) => hear(data);
