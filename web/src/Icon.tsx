const paths = {
  play: "M6 4.5v15l13-7.5z",
  arrow: "M4 12h15m-6-6 6 6-6 6",
  left: "m15 6-6 6 6 6",
  right: "m9 6 6 6-6 6",
  back: "M20 12H4m7-7-7 7 7 7",
  check: "m4 12 5 5L20 6",
  close: "m6 6 12 12m0-12L6 18",
  sound: "M3 9v6h4l5 4V5L7 9zM16 8a6 6 0 0 1 0 8M19 5a10 10 0 0 1 0 14",
  muted: "M3 9v6h4l5 4V5L7 9zM16 10l5 5m0-5-5 5",
  settings: "m10 3 .4-1h3.2l.9 2.6 2 .9 2.5-1 2.3 2.4-1.1 2.5.8 2 1.5.7v2.3l-2 1-.9 1.6.6 2-2.4 2.1-2.1-1-1.9.6-.7 1.3H10l-1-2-1.7-.8-2 .9L3 17.8l.9-2-.6-2L1.5 13v-3l2-.8 1-2-.6-1.8L6.1 3l2.2 1 1.7-1ZM15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0Z",
  guide: "M12 6C9 4 6 4 2 5v14c4-1 7-1 10 1 3-2 6-2 10-1V5c-4-1-7-1-10 1v14",
  calendar: "M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2ZM8 3v4m8-4v4M3 10h18m-9 3v5m-2.5-2.5h5",
  flag: "M5 21V3m0 1c6-4 9 4 15 0v10c-6 4-9-4-15 0",
  cube: "m12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5M12 12v10",
  shield: "m12 2 8 3v6q0 7-8 11-8-4-8-11V5zM8.5 12l2.5 2.5 5-5",
  target: "M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0Zm-4.5 0a5.5 5.5 0 1 1-11 0 5.5 5.5 0 0 1 11 0ZM12 11.6v.8",
  trophy: "M6 4h12v5a6 6 0 0 1-12 0V4Zm0 2H2q0 6 5 6m11-6h4q0 6-5 6m-5 3v5m-4 1h8",
  lock: "M5 10h14v11H5zM8 10V7a4 4 0 1 1 8 0v3m-4 5v2",
  undo: "M9 5 3 11l6 6m-6-6h11a6 6 0 0 1 6 6v2",
  reset: "M4 10a8 8 0 1 1 1 7M4 4v6h6",
  replay: "M20 9a9 9 0 1 0 0 7m0-13v6h-6m-4 0 5 3-5 3z",
  orbit: "M18 12a6 6 0 1 1-12 0 6 6 0 0 1 12 0ZM4 13C-2 23 25 10 22 6c-.6-1-2.5-.6-5 .1",
  home: "m2 11 10-8 10 8m-17-2v12h5v-7h4v7h5V9",
  spark: "m10 4 2.2 6.8L19 13l-6.8 2.2L10 22l-2.2-6.8L1 13l6.8-2.2L10 4Zm9-2v6m-3-3h6",
  bulb: "M9 18c0-4-4-4-4-9a7 7 0 0 1 14 0c0 5-4 5-4 9zM10 21h4",
  bolt: "M14 2 4 14h7l-1 8 10-12h-7z",
  aim: "M20 12a8 8 0 1 0-16 0 8 8 0 0 0 16 0ZM12 1v5m0 12v5M1 12h5m12 0h5M12 11.5v1",
  circuit: "M1 12h5m12 0h5M6 6h12v12H6z",
  pulse: "M2 12h5l3-9 4 18 3-9h5",
  flask: "M9 3h6m-5 0v7l-6 9q-1 2 2 2h12q3 0 2-2l-6-9V3M8 14h8",
  menu: "M3 6h18M3 12h18M3 18h18",
};

export type IconName = keyof typeof paths;

export function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" className="icon" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" fill={name === "play" || name === "bolt" ? "currentColor" : "none"}>
      <path d={paths[name]} />
    </svg>
  );
}

export function RankBadge() {
  return (
    <svg className="rankBadge" aria-hidden="true" width="50" height="54" viewBox="0 0 50 54" fill="none">
      <path d="M25 2 47 14.5v25L25 52 3 39.5v-25Z" stroke="#48eaff" strokeWidth="2" fill="#053457"/>
      <path d="M7 17 25 7l18 10v20L25 47 7 37Z" stroke="#2079a4" fill="#092049"/>
      <path d="m25 12 3.6 7.4 8.4 1.3-6 5.7 1.4 8.1-7.4-3.9-7.4 3.9 1.4-8.1-6-5.7 8.4-1.3Z" fill="#5ff5ff"/>
      <path d="m13 35 12 6 12-6" stroke="#4dcfeb" strokeWidth="2"/>
    </svg>
  );
}

export function Wordmark() {
  return (
    <svg className="wordmark" viewBox="0 0 860 116" fillRule="evenodd" aria-hidden="true">
      <defs>
        <linearGradient id="ice" x2="0" y2="1">
          <stop stopColor="#ffffff" /><stop offset=".58" stopColor="#f6fdff" /><stop offset="1" stopColor="#bed8ff" />
        </linearGradient>
        <linearGradient id="aqua" x2="0" y2="1">
          <stop stopColor="#82fffc" /><stop offset=".55" stopColor="#19efff" /><stop offset="1" stopColor="#00b6ff" />
        </linearGradient>
      </defs>
      <g transform="translate(22 5) skewX(-12)" fill="url(#ice)">
        <path d="M26 0H74Q98 0 98 24V67Q98 83 85 88L108 106H70L53 92H24Q0 92 0 69V24Q0 0 26 0ZM35 22Q28 22 28 30V62Q28 70 36 70H62Q70 70 70 62V30Q70 22 62 22Z"/>
        <path d="M108 0H136V61Q136 70 145 70H163Q172 70 172 61V0H200V67Q200 92 175 92H133Q108 92 108 67Z"/>
        <path d="M211 0H281Q303 0 303 20V26Q303 40 291 44Q306 47 306 62V71Q306 92 283 92H211ZM239 20V35H270Q276 35 276 28Q276 20 270 20ZM239 55V72H272Q279 72 279 63Q279 55 272 55Z"/>
        <path d="M316 0H344V92H316ZM352 0H437V23H409V92H381V23H352Z"/>
      </g>
      <g transform="translate(22 5) skewX(-12)" fill="url(#aqua)">
        <path d="M26 0H94V22H36Q28 22 28 30V62Q28 70 36 70H68V56H48V38H95V92H25Q0 92 0 68V24Q0 0 26 0Z" transform="translate(464)"/>
        <path transform="translate(569)" d="M24 0H73Q97 0 97 24V68Q97 92 73 92H24Q0 92 0 68V24Q0 0 24 0ZM36 22Q28 22 28 30V62Q28 70 36 70H61Q69 70 69 62V30Q69 22 61 22Z"/>
        <path d="M676 0H704V69H746V92H676ZM754 0H835V23H782V39H827V60H782V92H754Z"/>
      </g>
    </svg>
  );
}
