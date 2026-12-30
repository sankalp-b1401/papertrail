import type { Flag } from "./calendar";
import type { HoldReasonType, Service, Stage } from "./orders";

export const STAGE_LABELS: Record<Stage, string> = {
  RECEIVED: "Received",
  DOCS_CHECKED: "Documents checked",
  SUBMITTED: "Submitted",
  ISSUED: "Issued",
  DELIVERED: "Delivered",
  ON_HOLD: "On hold",
  REJECTED: "Rejected",
};

export const SERVICE_LABELS: Record<Service, string> = {
  POLICE_CERT: "Police certificate",
  APOSTILLE: "Apostille",
  FINGERPRINT: "Fingerprinting",
};

/** A hold saved before types existed has none and counts as internal. */
export const HOLD_REASON_LABELS: Record<HoldReasonType, string> = {
  INTERNAL: "Internal",
  CUSTOMER: "Customer needs to act",
};

export const FLAG_LABELS: Record<Flag, string> = {
  LATE: "Late",
  AT_RISK: "At risk",
  ON_TRACK: "On track",
  DELIVERED: "Delivered",
  REJECTED: "Rejected",
};

/** An order whose hold ran out is still saved as on hold, so staff see this instead. */
export function statusLabel({ stage, flag }: { stage: Stage; flag: Flag }) {
  return flag === "REJECTED" ? FLAG_LABELS.REJECTED : STAGE_LABELS[stage];
}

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
