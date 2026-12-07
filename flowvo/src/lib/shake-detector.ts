/**
 * Pure shake-detection helper for mobile DeviceMotion events.
 * Uses acceleration deltas (or raw linear acceleration) with a multi-spike window
 * and cooldown to prevent false triggers while sitting in a pocket or on a desk.
 */

export interface MotionSample {
  x: number;
  y: number;
  z: number;
  hasGravityIncluded: boolean;
  timestampMs: number;
}

export interface ShakeDetectorState {
  lastSample: MotionSample | null;
  spikeTimestamps: number[];
  lastTriggeredAt: number;
}

export const SHAKE_CONFIG = {
  /** Threshold in m/s² for linear acceleration (without gravity) */
  LINEAR_THRESHOLD: 17,
  /** Threshold in m/s² delta when acceleration includes gravity */
  GRAVITY_DELTA_THRESHOLD: 21,
  /** Number of sharp motion spikes required inside the window */
  REQUIRED_SPIKES: 2,
  /** Window (ms) inside which REQUIRED_SPIKES must occur */
  WINDOW_MS: 750,
  /** Minimum gap (ms) between distinct spikes so one shake gesture isn't double-counted in 1 frame */
  MIN_SPIKE_GAP_MS: 180,
  /** Cooldown (ms) after opening the bug report modal */
  COOLDOWN_MS: 4000,
} as const;

export function createShakeDetectorState(): ShakeDetectorState {
  return {
    lastSample: null,
    spikeTimestamps: [],
    lastTriggeredAt: 0,
  };
}

/**
 * Process a single DeviceMotion reading and return whether a deliberate shake gesture occurred.
 */
export function evaluateShakeMotion(
  state: ShakeDetectorState,
  sample: MotionSample
): boolean {
  const {
    LINEAR_THRESHOLD,
    GRAVITY_DELTA_THRESHOLD,
    REQUIRED_SPIKES,
    WINDOW_MS,
    MIN_SPIKE_GAP_MS,
    COOLDOWN_MS,
  } = SHAKE_CONFIG;

  if (
    state.lastTriggeredAt > 0 &&
    sample.timestampMs - state.lastTriggeredAt < COOLDOWN_MS
  ) {
    state.lastSample = sample;
    return false;
  }

  let isSpike = false;

  if (!sample.hasGravityIncluded) {
    const magnitude = Math.hypot(sample.x, sample.y, sample.z);
    isSpike = magnitude >= LINEAR_THRESHOLD;
  } else if (state.lastSample && state.lastSample.hasGravityIncluded) {
    const dx = sample.x - state.lastSample.x;
    const dy = sample.y - state.lastSample.y;
    const dz = sample.z - state.lastSample.z;
    const delta = Math.hypot(dx, dy, dz);
    isSpike = delta >= GRAVITY_DELTA_THRESHOLD;
  }

  state.lastSample = sample;

  if (!isSpike) {
    return false;
  }

  const recentSpikes = state.spikeTimestamps.filter(
    (ts) => sample.timestampMs - ts <= WINDOW_MS
  );
  const lastSpike = recentSpikes[recentSpikes.length - 1];

  if (lastSpike !== undefined && sample.timestampMs - lastSpike < MIN_SPIKE_GAP_MS) {
    state.spikeTimestamps = recentSpikes;
    return false;
  }

  recentSpikes.push(sample.timestampMs);
  state.spikeTimestamps = recentSpikes;

  if (recentSpikes.length >= REQUIRED_SPIKES) {
    state.spikeTimestamps = [];
    state.lastTriggeredAt = sample.timestampMs;
    return true;
  }

  return false;
}
