import type { Service, Stage } from "./orders";

export const FLAGS = ["LATE", "AT_RISK", "ON_TRACK", "DELIVERED", "REJECTED"] as const;
export type Flag = (typeof FLAGS)[number];

/** Working days each service may take. */
const TARGET_DAYS: Record<Service, number> = {
  POLICE_CERT: 10,
  APOSTILLE: 7,
  FINGERPRINT: 3,
};

/** An open order due this many working days from today, or sooner, is at risk. */
const AT_RISK_DAYS = 2;

export function isCalendarDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  // The round trip rejects dates such as 2027-02-30.
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

/**
 * Counts Monday to Friday, starting with the first weekday after the date.
 * Public holidays count as working days. UTC keeps time zones out of it.
 */
export function addWorkingDays(from: string, days: number) {
  const date = new Date(`${from}T00:00:00Z`);
  for (let left = days; left > 0; ) {
    date.setUTCDate(date.getUTCDate() + 1);
    const weekday = date.getUTCDay();
    if (weekday !== 0 && weekday !== 6) left -= 1;
  }
  return date.toISOString().slice(0, 10);
}

export function dueDateFor(receivedOn: string, service: Service) {
  return addWorkingDays(receivedOn, TARGET_DAYS[service]);
}

/**
 * A hold does not pause the deadline, so only Delivered changes the answer here.
 * toListItem checks for Rejected first, because that needs the hold as well.
 */
export function flagFor(stage: Stage, dueDate: string, today: string): Flag {
  if (stage === "DELIVERED") return "DELIVERED";
  // YYYY-MM-DD text sorts in date order.
  if (dueDate < today) return "LATE";
  return dueDate <= addWorkingDays(today, AT_RISK_DAYS) ? "AT_RISK" : "ON_TRACK";
}
