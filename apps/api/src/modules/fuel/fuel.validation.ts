import { z } from 'zod';
import { id, dateTime } from '@agriflow/shared';
import { positiveQuantity, money, quantity } from '../farmers/operations.js';
export { listSchema } from '@agriflow/shared';
export const fuelInput = z.strictObject({ idempotencyKey: id, jobId: id.optional(), equipmentId: id, liters: positiveQuantity, pricePerLiter: money, filledAt: dateTime, meterReading: quantity.optional(), notes: z.string().trim().max(1000).optional() });
