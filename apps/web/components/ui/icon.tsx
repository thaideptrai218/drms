const PATHS = {
  back: <path d="M15 5l-7 7 7 7"/>,
  scan: <path d="M4 8V5a1 1 0 011-1h3M16 4h3a1 1 0 011 1v3M20 16v3a1 1 0 01-1 1h-3M8 20H5a1 1 0 01-1-1v-3M4 12h16"/>,
  road: <path d="M7 4L4 20M17 4l3 16M12 4v3M12 11v3M12 18v2"/>,
  shop: <path d="M4 10v10h16V10M3 10l2-6h14l2 6zM10 20v-6h4v6"/>,
  more: <path d="M5 12h.01M12 12h.01M19 12h.01" strokeWidth="3.5"/>,
  next: <path d="M9 5l7 7-7 7"/>,
  phone: <path d="M6 3h3l2 5-2.5 1.5a12 12 0 006 6L16 13l5 2v3a3 3 0 01-3 3C10 21 3 14 3 6a3 3 0 013-3z"/>,
  nav: <path d="M12 3l7 17-7-4-7 4z"/>,
  here: <path d="M12 18a6 6 0 100-12 6 6 0 000 12zM12 2v4M12 18v4M2 12h4M18 12h4M12 12h.01"/>,
  ok: <path d="M5 12.5l4.5 4.5L19 7.5"/>,
  warn: <path d="M12 4l9 16H3zM12 10v4M12 17h.01"/>,
  truck: <path d="M3 6h11v11H3zM14 10h4l3 3v4h-7M7 20a2 2 0 100-4 2 2 0 000 4zM17 20a2 2 0 100-4 2 2 0 000 4z"/>,
  man: <path d="M12 11a4 4 0 100-8 4 4 0 000 8zM4 21c0-5 3.5-7 8-7s8 2 8 7"/>,
  pin: <path d="M12 21s7-6.5 7-12a7 7 0 00-14 0c0 5.500 7 12 7 12zM12 11.500a2.500 2.500 0 100-5 2.500 2.500 0 000 5z"/>,
  move: <path d="M12 4v16M8 8l4-4 4 4M8 16l4 4 4-4"/>,
  file: <path d="M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6"/>,
  img: <path d="M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4"/>,
  home: <path d="M4 11l8-7 8 7v9H4zM10 20v-6h4v6"/>,
  wait: <path d="M12 21a9 9 0 100-18 9 9 0 000 18zM12 7v5l3 2"/>,
  plus: <path d="M12 5v14M5 12h14"/>,
  minus: <path d="M5 12h14"/>,
  gear: <path d="M4 7h9M17 7h3M4 17h3M11 17h9M15 9.500a2.500 2.500 0 100-5 2.500 2.500 0 000 5zM9 19.500a2.500 2.500 0 100-5 2.500 2.500 0 000 5z"/>,
  lock: <path d="M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 017 0v3"/>,
  exit: <path d="M14 4H5v16h9M10 12h10M16 8l4 4-4 4"/>,
  cal: <path d="M4 6h16v14H4zM4 10h16M8 3v4M16 3v4"/>,
  cam: <path d="M4 8h4l1.500-3h5L16 8h4v11H4zM12 16.500a3 3 0 100-6 3 3 0 000 6z"/>,
  pen: <path d="M4 20l1-5L16 4l4 4L9 19z"/>,
  find: <path d="M11 18a7 7 0 100-14 7 7 0 000 14zM16 16l5 5"/>,
  filter: <path d="M4 6h16M7 12h10M10 18h4"/>,
  list: <path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01"/>,
  light: <path d="M8 3h8l-1.500 7h-5zM9.500 10v11h5V10M12 14v2"/>,
  link: <path d="M10 14a4 4 0 006 0l3-3a4 4 0 00-6-6l-1 1M14 10a4 4 0 00-6 0l-3 3a4 4 0 006 6l1-1"/>,
  undo: <path d="M9 7L4 12l5 5M4 12h10a6 6 0 016 6"/>,
  grip: <path d="M5 8h14M5 12h14M5 16h14"/>,
  tap: <path d="M9 11V5a2 2 0 014 0v6l5 1.500a2 2 0 011.500 2L18.500 21H10l-5-6a1.700 1.700 0 012.500-2z"/>,
  x: <path d="M6 6l12 12M18 6L6 18"/>,
};

export type IconName = keyof typeof PATHS;

/** Decorative only; the button or text next to it carries the label. */
export function Icon({ name }: { name: IconName }) {
  return (
    <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
      {PATHS[name]}
    </svg>
  );
}
