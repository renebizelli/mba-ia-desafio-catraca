import { randomInt } from 'node:crypto';

export interface GatewayAnswer {
  approved: boolean;
  delayMs: number;
}

type Range = [min: number, max: number];

/** Reads a delay range such as `2000-4500`, in milliseconds. */
function readRange(name: string, standard: Range): Range {
  const value = process.env[name];
  if (!value) return standard;
  const match = /^(\d+)-(\d+)$/.exec(value);
  if (!match || Number(match[1]) > Number(match[2])) throw new Error(`Invalid ${name}: ${value}`);
  return [Number(match[1]), Number(match[2])];
}

// The brief asks for 2 to 5 s and 30 to 40 s. The margin covers the polling and the network.
const FAST = readRange('GATEWAY_FAST_MS', [2_000, 4_000]);
const SLOW = readRange('GATEWAY_SLOW_MS', [31_000, 38_000]);

const BEHAVIOUR: Record<string, { approved: boolean; range: Range }> = {
  '0001': { approved: true, range: FAST },
  '0002': { approved: false, range: FAST },
  '0003': { approved: true, range: SLOW },
  '0004': { approved: false, range: SLOW },
};

/** How the simulated gateway answers a card. Unknown endings are declined. */
export function simulateAnswer(cardNumber: string): GatewayAnswer {
  const { approved, range } = BEHAVIOUR[cardNumber.slice(-4)] ?? { approved: false, range: FAST };
  return { approved, delayMs: randomInt(range[0], range[1] + 1) };
}
