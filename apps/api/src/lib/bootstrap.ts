import { ports } from "../modules/jobs/execution.js";
import { breakdownPorts } from "../modules/jobs/breakdown.js";
import { intakePorts } from "../modules/requests/intake.js";
import { completeBooking } from "../modules/bookings/bookings.completion.js";
import { verifiedUsageAdapter } from "./verified-usage.js";
import {
  bookingIntakeAdapter,
  breakdownReportingAdapter,
  linkBookingSource,
} from "./port-adapters.js";

let bound = false;

/**
 * Binds all cross-module transaction ports at application startup.
 * Every adapter executes strictly inside the caller's Prisma transaction client (tx).
 */
export function bindApplicationPorts() {
  if (bound) return;
  ports.completeBooking = completeBooking;
  ports.verifiedUsage = verifiedUsageAdapter;
  intakePorts.booking = bookingIntakeAdapter;
  intakePorts.linkSource = linkBookingSource;
  breakdownPorts.reporting = breakdownReportingAdapter;
  bound = true;
}

export function resetApplicationPortsForTest() {
  ports.completeBooking = undefined;
  ports.verifiedUsage = undefined;
  intakePorts.booking = undefined;
  intakePorts.linkSource = undefined;
  breakdownPorts.reporting = undefined;
  bound = false;
}
