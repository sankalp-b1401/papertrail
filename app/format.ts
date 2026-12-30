import { formatDate, SERVICE_LABELS } from "../lib/labels";
import type { Service } from "../lib/orders";

/** Service names as they appear in page titles. */
export const SERVICE_TITLES: Record<Service, string> = {
  ...SERVICE_LABELS,
  POLICE_CERT: "Police Certificate",
};

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** "2027-01-06" becomes "6 Jan 2027". */
export function formatShortDate(isoDate: string) {
  return formatDate(isoDate).replace(/^0/, "");
}

/** "2027-01-11" becomes "Mon, 11 Jan 2027". */
export function formatToday(isoDate: string) {
  const weekday = WEEKDAYS[new Date(`${isoDate}T00:00:00Z`).getUTCDay()];
  return `${weekday}, ${formatShortDate(isoDate)}`;
}

/** An instant in the reader's own time zone, such as "6 Jan 2027, 11:20 am". */
export function formatEventTime(isoInstant: string) {
  const time = new Date(isoInstant);
  const pad = (value: number) => String(value).padStart(2, "0");
  const day = `${time.getFullYear()}-${pad(time.getMonth() + 1)}-${pad(time.getDate())}`;
  const hours = time.getHours();
  return `${formatShortDate(day)}, ${hours % 12 || 12}:${pad(time.getMinutes())} ${hours < 12 ? "am" : "pm"}`;
}
