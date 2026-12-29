import type { Flag } from "./calendar";
import type { Service, Stage } from "./orders";

export const STAGE_LABELS: Record<Stage, string> = {
  RECEIVED: "Received",
  DOCS_CHECKED: "Documents checked",
  SUBMITTED: "Submitted",
  ISSUED: "Issued",
  DELIVERED: "Delivered",
  ON_HOLD: "On hold",
};

export const SERVICE_LABELS: Record<Service, string> = {
  POLICE_CERT: "Police certificate",
  APOSTILLE: "Apostille",
  FINGERPRINT: "Fingerprinting",
};

export const FLAG_LABELS: Record<Flag, string> = {
  LATE: "Late",
  AT_RISK: "At risk",
  ON_TRACK: "On track",
  DELIVERED: "Delivered",
};

const MONTHS = [
  "January", "February", "March", "April", "May", "June", "July",
  "August", "September", "October", "November", "December",
];

/** "2027-01-07" becomes "07 Jan 2027". */
export function formatDate(isoDate: string) {
  const [year, month, day] = isoDate.split("-");
  return `${day} ${MONTHS[Number(month) - 1].slice(0, 3)} ${year}`;
}

/** "2027-01-07T09:15:30.000Z" becomes "07 Jan 2027, 09:15 UTC". */
export function formatDateTime(isoInstant: string) {
  return `${formatDate(isoInstant.slice(0, 10))}, ${isoInstant.slice(11, 16)} UTC`;
}

/** "2027-01-07" becomes "7 January 2027". */
export function formatLongDate(isoDate: string) {
  const [year, month, day] = isoDate.split("-");
  return `${Number(day)} ${MONTHS[Number(month) - 1]} ${year}`;
}
