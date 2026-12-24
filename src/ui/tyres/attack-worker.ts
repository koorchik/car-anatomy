// The worker of the laps against the clock: the runs off the page's thread (attack-job.ts), each lap sent as it is ready.

import { workerPort } from '../../shared/worker-serve.ts';
import { serveAttack, type AttackAnswer, type AttackMessage } from './attack-job.ts';

const scope = workerPort<AttackMessage, AttackAnswer>();
const hear = serveAttack((answer) => scope.postMessage(answer));

scope.onmessage = ({ data }) => hear(data);
