/** Drawn by hand to match the approved artwork. All of them are decorative. */

type Line = [x1: number, y1: number, x2: number, y2: number];

const INK = "#04302f";
const PETROL = "#07543f";
const PAPER = "#fff8ea";

/** Turns pen strokes into one path, which is much lighter than many elements. */
function strokes(lines: Line[]) {
  return lines.map(([x1, y1, x2, y2]) => `M${x1} ${y1}L${x2} ${y2}`).join("");
}

/** Evenly spaced pen strokes with a small repeating wobble, like a real hand. */
function hatch(count: number, line: (index: number, wobble: number) => Line) {
  return strokes(Array.from({ length: count }, (_, i) => line(i, ((i * 7) % 5) - 2)));
}

const WING_SHADE = hatch(70, (i, w) => [735 + i * 8 + w, 640, 855 + i * 8, 440 - w * 2 - i * 4]);
const FLAP_SHADE = hatch(20, (i, w) => [742 + i * 8, 640 + w, 822 + i * 8, 480 - w]);

export function PaperPlane({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="200 160 1115 660" fill="none" aria-hidden="true">
      <defs>
        <clipPath id="plane-body"><path d="M780 455 1298 176 845 490 755 628z" /></clipPath>
        <clipPath id="plane-flap"><path d="M845 495 888 536 755 628z" /></clipPath>
        <filter id="plane-shadow" x="-10%" y="-10%" width="125%" height="130%">
          <feDropShadow dx="6" dy="16" stdDeviation="11" floodColor="#2c7d5c" floodOpacity=".3" />
        </filter>
      </defs>
      <path
        d="M215 806C300 818 392 790 456 744 520 698 556 640 549 594 541 549 500 530 455 541 402 554 371 612 375 660 380 706 412 738 456 750 570 782 680 728 750 632"
        stroke={INK} strokeWidth="7.5" strokeDasharray="25 14"
      />
      <g stroke={INK} strokeWidth="8.5" strokeLinejoin="round" strokeLinecap="round">
        <g filter="url(#plane-shadow)">
          <path d="M780 455 1296 178 845 490 755 628z" fill="#efe9da" />
          <path d="M845 495 888 536 755 628z" fill="#e4e3d2" />
          <path d="M1290 174 622 354q-20 7-3 18l161 83L1298 180z" fill={PAPER} />
          <path d="M1299 184 1000 590q-12 17-28 5L845 492 1294 176q9-1 5 8z" fill={PAPER} />
        </g>
        <g strokeWidth="2.2" stroke="#4c5650">
          <path d={WING_SHADE} clipPath="url(#plane-body)" />
          <path d={FLAP_SHADE} clipPath="url(#plane-flap)" />
        </g>
        <path d="M780 455 1297 178M845 492 1297 178M780 455 755 628 845 495M755 628 888 536" />
      </g>
    </svg>
  );
}

const STACK_SHADE = [
  hatch(46, (i, w) => [528 + i * 7, 752 + i * 0.6 + w, 512 + i * 7, 796 - i * 0.7]),
  hatch(46, (i, w) => [520 + i * 7, 802 - i * 0.6 + w, 500 + i * 7, 842 - i * 1.6]),
].join("");

export function Clipboard({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="350 75 920 785" fill="none" aria-hidden="true">
      <defs>
        <filter id="clipboard-shadow" x="-10%" y="-10%" width="125%" height="125%">
          <feDropShadow dx="4" dy="14" stdDeviation="11" floodColor="#8a6b3a" floodOpacity=".26" />
        </filter>
        <clipPath id="stack-shade"><path d="M524 744 880 768 520 842 505 812z" /></clipPath>
      </defs>
      <g stroke={INK} strokeWidth="8" strokeLinejoin="round" strokeLinecap="round">
        <g filter="url(#clipboard-shadow)">
          <path d="M700 262 392 330q-30 8-24 38L485 818q8 32 38 25L880 768z" fill={PAPER} />
          <path d="M700 226 486 251q-32 5-28 37l58 480q5 34 40 30l324-28z" fill={PAPER} />
          <path d={STACK_SHADE} clipPath="url(#stack-shade)" stroke="#5c6155" strokeWidth="2.4" />
          <path
            d="M614 173 1044 204q29 3 26 33L1026 749q-4 29-32 27L574 743q-28-3-26-31L585 200q3-28 29-27z"
            fill={PAPER}
          />
        </g>
        <path
          d="M740 147 787 151C783 74 884 70 883 157L926 160Q952 162 949 187L945 220Q942 242 920 240L732 227Q710 225 712 203L715 170Q718 146 740 147z"
          fill="#86d9a0"
        />
        <path d="M722 217 936 231" stroke="#5bb07c" strokeWidth="3" />
        <circle cx="835" cy="137" r="17" fill={PAPER} strokeWidth="6.5" />
        <path d="M748 350 988 368M740 464 976 482M731 579 967 598" strokeWidth="6.5" />
        <path
          d="M641 344 662 374 714 314M632 457 654 489 706 430M623 572 645 604 697 545"
          stroke="#075247" strokeWidth="13"
        />
        <path d="M1191 361 1204 342Q1220 324 1240 339 1258 353 1249 371L1237 391 1031 692 960 742 980 658z" fill="#f6ead3" />
        <path d="M1191 361 1237 391 1031 692Q1018 688 1019 672 1003 680 1000 660 990 664 980 658z" fill="#075f50" />
        <path d="M1191 361 1204 342Q1220 324 1240 339 1258 353 1249 371L1237 391z" fill="#e4dfd3" />
        <path d="M968 709Q978 711 985 724L960 742z" fill="#0b6b56" strokeWidth="4" />
        <path d="M1204 372 1000 655M1226 388 1025 680" stroke="#4d9682" strokeWidth="3.5" />
      </g>
    </svg>
  );
}

const SHEET_SHADE = hatch(17, (i, w) => {
  const y = 292 + i * 38;
  return [411, y + w * 2, i < 1 ? 342 : 330 + w * 2, y + 92 + w * 3];
});
const GROUND_SHADE = [
  strokes([[278, 932, 98, 1030], [300, 935, 132, 1040]]),
  hatch(6, (i, w) => [330 + i * 24, 940 + i * 2, 192 + i * 38 + w * 3, 1050 + i * 5]),
  hatch(16, (i, w) => [452 + i * 34, 1030 + (i % 3) * 3, 386 + i * 35 + w * 3, 1080 + (i % 4) * 6]),
  strokes([[1092, 1030, 992, 1092], [1122, 1036, 1050, 1082]]),
].join("");
const TICKS: Line[] = [
  [921, 742, 921, 768], [921, 1006, 921, 1034], [772, 887, 799, 887], [1046, 887, 1070, 887],
  [820, 789, 834, 803], [834, 971, 819, 986], [1008, 973, 1022, 987],
];

export function Documents({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="85 75 1050 1035" fill="none" aria-hidden="true">
      <g stroke={PETROL} strokeWidth="16" strokeLinejoin="round" strokeLinecap="round">
        <path d={GROUND_SHADE} stroke="#123c33" strokeWidth="3.2" />
        <path d="M792 500V132q0-40-40-37L316 127q-38 4-38 42V892q0 38 38 38H500" fill="#fffbf0" />
        <path d={SHEET_SHADE} stroke="#123c33" strokeWidth="3.2" />
        <path d="M878 237 1048 410V1022H456q-36 0-36-36V273q0-36 36-36z" fill="#fffbf0" />
        <path d="M875 240V374q0 40 40 40h132" />
        <path d="M545 482H763M545 582H886M545 687H742" strokeWidth="19" />
        <circle cx="921" cy="886" r="178" fill="#fffbf0" />
        <path d={strokes(TICKS)} stroke="#17443b" strokeWidth="8.5" strokeLinecap="butt" />
        <path d="M921 886 1015 795" strokeWidth="19" />
        <circle cx="921" cy="886" r="20" fill={PETROL} />
      </g>
    </svg>
  );
}
