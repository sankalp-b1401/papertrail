import { isCalendarDate } from "./calendar";

/** The date the whole app treats as today. Change it here or set TODAY. */
const DEFAULT_TODAY = "2027-01-11";

export function getToday() {
  const today = process.env.TODAY ?? DEFAULT_TODAY;
  if (!isCalendarDate(today)) {
    throw new Error(`TODAY must be a real YYYY-MM-DD date (got "${today}")`);
  }
  return today;
}
