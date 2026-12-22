import React from 'react';

/** Line icons on a 20-unit grid, drawn for HireLens. */
const PATHS = {
  home: 'M3.5 9 10 3.5 16.5 9v7a.5.5 0 0 1-.5.5h-3.5V12h-5v4.5H4a.5.5 0 0 1-.5-.5z',
  search: 'M9 14.5a5.5 5.5 0 1 0 0-11 5.5 5.5 0 0 0 0 11Zm4-1.5 3.5 3.5',
  bookmark: 'M5.5 3.5h9v13L10 13l-4.5 3.5z',
  file: 'M5.5 2.5h6l3.5 3.5v11.5h-9.5zM11.5 2.5V6H15M8 10h4.5M8 13h4.5',
  path: 'M4 16.5c0-4 5-3 5-6.5S4 8 4 5m0 0 2 2M4 5 2 7M12.5 5.5h5M12.5 10h5M12.5 14.5h5',
  inbox: 'M3 11.5 5.5 4h9l2.5 7.5v5H3zM3 11.5h4l1 2h4l1-2h4',
  calendar: 'M3.5 5h13v11.5h-13zM3.5 8.5h13M7 3v3.5M13 3v3.5',
  user: 'M10 10a3.25 3.25 0 1 0 0-6.5 3.25 3.25 0 0 0 0 6.5ZM3.75 16.5c.6-2.7 3-4 6.25-4s5.65 1.3 6.25 4',
  users: 'M7.5 9.5a2.75 2.75 0 1 0 0-5.5 2.75 2.75 0 0 0 0 5.5ZM2.5 16c.4-2.6 2.4-4 5-4s4.6 1.4 5 4M13 4.300a2.6 2.6 0 0 1 0 5M14.5 12.200c1.8.5 2.8 1.8 3 3.8',
  bell: 'M5 14V9a5 5 0 0 1 10 0v5l1.5 1h-13zM8.5 17h3',
  settings: 'M3 6h8M15 6h2M3 14h2M9 14h8M13 8a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM7 16a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z',
  logout: 'M8 3.500H4v13h4M8.5 10h8M13.5 7l3 3-3 3',
  menu: 'M3 6h14M3 10h14M3 14h14',
  close: 'M5 5l10 10M15 5 5 15',
  back: 'M12 5l-5 5 5 5',
  briefcase: 'M3 6.500h14v10H3zM7.5 6.500V4h5v2.500M3 11h14',
  building: 'M4.5 16.500v-13h7v13M11.5 8h4v8.500M2.5 16.500h15M7 6.500h2M7 9.500h2M7 12.500h2',
  shield: 'M10 2.5 16 5v5c0 3.5-2.5 6-6 7.500C6.5 16 4 13.5 4 10V5zM7.5 10l1.8 1.800L12.8 8.3',
  list: 'M7 5.500h10M7 10h10M7 14.500h10M3.5 5.500h.01M3.5 10h.01M3.5 14.500h.01',
  plus: 'M10 4.500v11M4.5 10h11',
  check: 'M4.5 10.5 8 14l7.5-8',
  info: 'M10 17a7 7 0 1 0 0-14 7 7 0 0 0 0 14ZM10 9.500v4M10 6.700v.01',
  alert: 'M10 3 17.5 16.500h-15zM10 8.500V12M10 14.300v.01',
  upload: 'M10 13V4M6.5 7 10 3.5 13.5 7M4 13v3.500h12V13',
  pause: 'M7.500 5v10M12.500 5v10',
  play: 'M7 4.500 15 10l-8 5.500z',
  arrow: 'M4 10h12M11.5 5.500 16 10l-4.500 4.500',
  spark: 'M10 2.500 11.600 8.400 17.500 10l-5.900 1.600L10 17.500 8.400 11.600 2.500 10l5.900-1.600zM15.500 3v3M14 4.500h3',
  lock: 'M5 9h10v8H5zM7 9V6.500a3 3 0 0 1 6 0V9M10 12.200v1.600',
  eye: 'M2.500 10S5.200 4.500 10 4.500 17.500 10 17.500 10 14.800 15.500 10 15.500 2.500 10 2.500 10ZM10 12.300a2.300 2.300 0 1 0 0-4.600 2.300 2.300 0 0 0 0 4.600Z',
  layers: 'M10 3 17 6.800 10 10.600 3 6.800zM3 10.200l7 3.800 7-3.800M3 13.600l7 3.800 7-3.800',
} as const;

export type IconName = keyof typeof PATHS;

export const Icon: React.FC<{ name: IconName; size?: number }> = ({ name, size = 18 }) => (
  <svg className="icon" width={size} height={size} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={PATHS[name]} />
  </svg>
);

/** The lens over two lines of a resume. */
export const LogoMark: React.FC<{ size?: number }> = ({ size = 24 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" aria-hidden="true">
    <circle cx="10.5" cy="10.5" r="7.5" strokeWidth="2" />
    <path d="m16.2 16.2 4.8 4.8" strokeWidth="2.5" />
    <path d="M7.5 9h6M7.5 12.200h3.5" strokeWidth="1.6" />
  </svg>
);
