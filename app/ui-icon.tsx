const paths = {
  person: "M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M4 21v-2a5 5 0 0 1 5-5h6a5 5 0 0 1 5 5v2",
  check: "m5 12 4 4L19 6",
  pause: "M9 5v14M15 5v14",
  play: "M8 5l11 7-11 7z",
  history: "M3 4v5h5 M3.5 9a9 9 0 1 1-.5 4 M12 8v5l3 2",
  all: "m12 3 10 5-10 5L2 8z M2 12l10 5 10-5 M2 16l10 5 10-5",
  LATE: "M21.5 12a9.5 9.5 0 1 1-19 0 9.5 9.5 0 1 1 19 0 M12 7v6m0 4v-.2",
  AT_RISK: "M21.5 12a9.5 9.5 0 1 1-19 0 9.5 9.5 0 1 1 19 0 M12 6v6l4 2",
  ON_TRACK: "M21 11v1a9 9 0 1 1-5-8 M8 11l4 4 9-10",
  DELIVERED: "m3 7 9-5 9 5v10l-9 5-9-5z M3 7l9 5 9-5 M12 12v10 M7.5 4.5l9 5v3",
  POLICE_CERT: "M12 2c3 2 6 3 9 3v6q0 7-9 11-9-4-9-11V5q4 0 9-3z M8.5 11.5 11 14l5-5",
  APOSTILLE: "M4 21h16 M4 17v-2q0-3 3-3h2q1-2-1-5a4 4 0 1 1 8 0q-2 3-1 5h2q3 0 3 3v2z",
  FINGERPRINT: "M3 11a9 9 0 0 1 17-4 M3 15v-1 M6 18q1-2 1-7a5 5 0 0 1 10 0q0 6-2 10 M10 21q2-5 2-10 M21 11q0 5-1 7",
  calendar: "M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2z M7 3v4m10-4v4M3 10h18 M8 15h2",
  filter: "M3 6h18M6 12h12M10 18h4",
  down: "m6 9 6 6 6-6",
  refresh: "M20 10a8 8 0 1 0-2 8 M20 4v6h-6",
  help: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M9 9a3 3 0 1 1 4 3q-1 .5-1 2 M12 17v.2",
  back: "M20 12H4m7-7-7 7 7 7",
  close: "M6 6l12 12M18 6 6 18",
  arrow: "M4 12h16m-7-7 7 7-7 7",
};

export function Icon({ name, size = 20 }: { name: keyof typeof paths; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"
      fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d={paths[name]} />
    </svg>
  );
}
