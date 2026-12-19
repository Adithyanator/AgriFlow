import type { Prisma } from "@prisma/client";
import type { QueueScoreBreakdown } from "@agriflow/shared";

export type QueueWeights = {
  waiting: number;
  urgency: number;
  timeWindow: number;
  waitCapDays: number;
  starvationBoostDays: number;
};

export const DEFAULT_QUEUE_WEIGHTS: QueueWeights = {
  waiting: 0.5,
  urgency: 0.3,
  timeWindow: 0.2,
  waitCapDays: 7,
  starvationBoostDays: 5,
};

function clamp(n: number, min = 0, max = 100) {
  return Math.max(min, Math.min(max, n));
}

function round2(n: number) {
  return Math.round(n * 100) / 100;
}

export function normalizeWeights(input?: Partial<QueueWeights>): QueueWeights {
  const waiting = Number(input?.waiting ?? DEFAULT_QUEUE_WEIGHTS.waiting);
  const urgency = Number(input?.urgency ?? DEFAULT_QUEUE_WEIGHTS.urgency);
  const timeWindow = Number(
    input?.timeWindow ?? DEFAULT_QUEUE_WEIGHTS.timeWindow,
  );
  const sum = waiting + urgency + timeWindow;
  if (!Number.isFinite(sum) || sum <= 0) return { ...DEFAULT_QUEUE_WEIGHTS };
  return {
    waiting: round2(waiting / sum),
    urgency: round2(urgency / sum),
    timeWindow: round2(1 - round2(waiting / sum) - round2(urgency / sum)),
    waitCapDays: Math.max(
      1,
      Number(input?.waitCapDays ?? DEFAULT_QUEUE_WEIGHTS.waitCapDays),
    ),
    starvationBoostDays: Math.max(
      1,
      Number(
        input?.starvationBoostDays ?? DEFAULT_QUEUE_WEIGHTS.starvationBoostDays,
      ),
    ),
  };
}

export async function loadQueueWeights(
  tx: Prisma.TransactionClient,
): Promise<QueueWeights> {
  const settings = await tx.systemSetting.findMany({
    where: {
      key: { in: ["queue.weights", "queue.waitCapDays", "queue.starvationDays"] },
    },
  });
  const map = new Map(settings.map((s) => [s.key, s.value]));
  const rawWeights = map.get("queue.weights") as
    | { waiting?: number; urgency?: number; timeWindow?: number }
    | undefined;
  return normalizeWeights({
    waiting: rawWeights?.waiting,
    urgency: rawWeights?.urgency,
    timeWindow: rawWeights?.timeWindow,
    waitCapDays: Number(
      map.get("queue.waitCapDays") ?? DEFAULT_QUEUE_WEIGHTS.waitCapDays,
    ),
    starvationBoostDays: Number(
      map.get("queue.starvationDays") ??
        DEFAULT_QUEUE_WEIGHTS.starvationBoostDays,
    ),
  });
}

export type ScoreInput = {
  requestedAt: Date;
  requestedDate: Date;
  urgency: number; // 1..5
  weatherReady: boolean;
  overridePriority?: number | null;
  overrideReason?: string | null;
  now?: Date;
  weights?: QueueWeights;
  isRescheduled?: boolean;
};

/**
 * Deterministic, explainable AgriQueue priority calculation.
 * Formula: priorityScore = (waitingScore * 0.50) + (urgencyScore * 0.30) + (timeWindowScore * 0.20)
 * All component scores are normalized to [0, 100].
 * Original requestedAt is ALWAYS used so rescheduling preserves queue seniority.
 */
export function calculateQueueScore(input: ScoreInput): QueueScoreBreakdown {
  const weights = input.weights ?? DEFAULT_QUEUE_WEIGHTS;
  const now = input.now ?? new Date();
  const elapsedMs = Math.max(0, now.getTime() - input.requestedAt.getTime());
  const waitingDays = round2(elapsedMs / (1000 * 60 * 60 * 24));

  // Linear ramp capped at 100 once waitCapDays is reached (prevents unbounded skew while protecting long waits)
  const rawWaitScore = clamp((waitingDays / weights.waitCapDays) * 100);
  const starvationProtected = waitingDays >= weights.starvationBoostDays;
  const waitingScore = round2(
    starvationProtected ? Math.max(rawWaitScore, 85) : rawWaitScore,
  );

  // Crop / operational urgency mapped cleanly from 1..5 to 20..100
  const normalizedUrgency = clamp(input.urgency, 1, 5);
  const urgencyScore = round2((normalizedUrgency / 5) * 100);

  // Time-window suitability: weather readiness + proximity to requested work date
  const hoursToRequested =
    (input.requestedDate.getTime() - now.getTime()) / (1000 * 60 * 60);
  let proximityScore = 70;
  if (hoursToRequested < 0) {
    // Already past requested window: prioritize promptly
    proximityScore = 100;
  } else if (hoursToRequested <= 24) {
    proximityScore = 95;
  } else if (hoursToRequested <= 72) {
    proximityScore = 80;
  } else if (hoursToRequested <= 168) {
    proximityScore = 60;
  } else {
    proximityScore = 40;
  }
  const timeWindowScore = round2(
    clamp(input.weatherReady ? proximityScore : proximityScore * 0.35),
  );

  const combinedScore = round2(
    clamp(
      waitingScore * weights.waiting +
        urgencyScore * weights.urgency +
        timeWindowScore * weights.timeWindow,
    ),
  );

  const overridden = Boolean(
    input.overrideReason &&
      input.overridePriority !== null &&
      input.overridePriority !== undefined,
  );
  const finalPriority = overridden
    ? Math.round(clamp(input.overridePriority!))
    : Math.round(combinedScore);

  const explanation: string[] = [
    `Waiting ${waitingDays}d → ${waitingScore}/100 (${Math.round(weights.waiting * 100)}% weight)`,
    `Urgency ${normalizedUrgency}/5 → ${urgencyScore}/100 (${Math.round(weights.urgency * 100)}% weight)`,
    `${input.weatherReady ? "Field weather-ready" : "Weather hold"} · time window → ${timeWindowScore}/100 (${Math.round(weights.timeWindow * 100)}% weight)`,
  ];
  if (input.isRescheduled) {
    explanation.push(
      `Original request timestamp preserved (${input.requestedAt.toISOString().slice(0, 10)})`,
    );
  }
  if (starvationProtected) {
    explanation.push(
      `Starvation protection active (waited ≥ ${weights.starvationBoostDays} days)`,
    );
  }
  if (overridden) {
    explanation.push(
      `Dispatcher override to ${finalPriority} (reason: ${input.overrideReason})`,
    );
  }

  return {
    waitingScore,
    urgencyScore,
    timeWindowScore,
    combinedScore,
    finalPriority,
    waitingDays,
    starvationProtected,
    overridden,
    weights: {
      waiting: weights.waiting,
      urgency: weights.urgency,
      timeWindow: weights.timeWindow,
    },
    explanation,
  };
}

/**
 * Recalculates priority scores for all eligible QUEUED / RESCHEDULE_REQUIRED bookings.
 * Preserves original requestedAt and respects explicit dispatcher overrides.
 */
export async function recalculateQueue(
  tx: Prisma.TransactionClient,
  now = new Date(),
) {
  const weights = await loadQueueWeights(tx);
  const entries = await tx.queueEntry.findMany({
    where: {
      booking: {
        status: { in: ["QUEUED", "RESCHEDULE_REQUIRED", "REQUESTED"] },
      },
    },
    include: {
      booking: {
        include: {
          field: { include: { crop: { include: { weatherRule_crop: true } } } },
          rescheduleEvent_booking: { take: 1 },
        },
      },
    },
  });

  // Load recent rainfall records per village for quick weather readiness evaluation
  const villageIds = [
    ...new Set(entries.map((e) => e.booking.field.villageId)),
  ];
  const rainWindowStart = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const rainRecords = villageIds.length
    ? await tx.rainfallRecord.findMany({
        where: {
          villageId: { in: villageIds },
          measuredAt: { gte: rainWindowStart, lte: now },
        },
      })
    : [];

  for (const entry of entries) {
    const cropRule = entry.booking.field.crop.weatherRule_crop;
    let weatherReady = true;
    if (cropRule) {
      const windowMs = cropRule.windowDays * 24 * 60 * 60 * 1000;
      const since = new Date(
        Math.min(entry.booking.requestedDate.getTime(), now.getTime()) -
          windowMs,
      );
      const totalMm = rainRecords
        .filter(
          (r) =>
            r.villageId === entry.booking.field.villageId &&
            r.measuredAt >= since,
        )
        .reduce((acc, r) => acc + Number(r.millimeters), 0);
      if (totalMm >= Number(cropRule.thresholdMm)) {
        weatherReady = false;
      }
    }

    const score = calculateQueueScore({
      requestedAt: entry.requestedAt,
      requestedDate: entry.booking.requestedDate,
      urgency: entry.urgency || 3,
      weatherReady,
      overridePriority: entry.overrideReason ? entry.priority : null,
      overrideReason: entry.overrideReason,
      now,
      weights,
      isRescheduled: entry.booking.rescheduleEvent_booking.length > 0,
    });

    await tx.queueEntry.update({
      where: { id: entry.id },
      data: {
        weatherReady,
        priority: score.finalPriority,
      },
    });
  }

  return entries.length;
}
