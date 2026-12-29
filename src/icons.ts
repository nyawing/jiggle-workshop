const paths = {
  folder:'M3 19V5h6l2 2h9v4 M3 19l2.5-8H22l-2.5 8H3z',
  link:'M10 13.9a4.6 4.6 0 0 0 6.6 0l3.2-3.2a4.6 4.6 0 0 0-6.5-6.5l-1.5 1.5 M14 10.1a4.6 4.6 0 0 0-6.6 0l-3.2 3.2a4.6 4.6 0 0 0 6.5 6.5l1.5-1.5',
  arrow:'M5 12h14m-6-6 6 6-6 6',
  cube:'M12 2 3 7v10l9 5 9-5V7L12 2ZM3 7l9 5 9-5m-9 5v10',
  save:'M5 3h11l5 5v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5q0-2 2-2ZM7 3v6h9V3M7 21v-7h10v7',
  undo:'M9 5 3 11l6 6M3 11h11q7 0 7 8',
  keys:'M4 5h16q2 0 2 2v10q0 2-2 2H4q-2 0-2-2V7q0-2 2-2ZM6 9h.2m3.8 0h.2m3.8 0h.2m3.8 0h.2M6 12h.2m3.8 0h.2m3.8 0h.2m3.8 0h.2M8 15h8',
  bones:'M4 18a2 2 0 1 0 4 0 2 2 0 1 0-4 0Zm12-12a2 2 0 1 0 4 0 2 2 0 1 0-4 0ZM5 16l5-6 6-3m-8 12 6-5 3-6m-7 2 4 4',
  paint:'M9 13 18 3q1.3-1.4 2.7.1Q22 4.4 21 6l-10 10M3 21c4 .4 10-.7 8-5-2-4-6-2-6 1 0 2-1 3-2 4Z',
  erase:'M8 20 2.5 14.5l11-12 8.5 8L13 20H8ZM7 10l8 8m-4 2h10',
  smooth:'M2 7q5-4 10 0t10 0M2 12q5-4 10 0t10 0M2 17q5-4 10 0t10 0',
  select:'M3 7V3h4M11 3h2m4 0h4v4m0 4v2M3 11v2m0 4v4h4m4 0h2m0-8 8 3-3.5 1.5L16 21z',
  gradient:'M3 4h18v16H3z M6 4v16 M9 4v16 M12 4v16 M15.5 4v.1m0 3v.1m0 3v.1m0 3v.1m0 3v.1m0 3v.1',
  play:'M6 4l13 8-13 8z',
  stop:'M5 5h14v14H5z',
  reset:'M4 10a8 8 0 1 1 1 7M4 4v6h6',
  minus:'M5 12h14', plus:'M5 12h14m-7-7v14',
  focus:'M9 4H4v5m11-5h5v5M4 15v5h5m6 0h5v-5M9 12a3 3 0 1 0 6 0 3 3 0 1 0-6 0Z',
  grid:'M4 4h16v16H4z M4 9.3h16M4 14.7h16M9.3 4v16M14.7 4v16',
  mirror:'M12 2v3m0 4v6m0 4v3M8 5l-6 13h6zM16 5l6 13h-6z',
  cursor:'M4 3l16 7.5-7 2.5-3 7L4 3Z',
  trash:'M3 6h18 M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
  pin:'M19 10q0 4-7 11-7-7-7-11a7 7 0 1 1 14 0ZM9.5 10a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0',
  joint:'M5 6a2 2 0 1 1 4 0 2 2 0 1 1-4 0M15 9a2 2 0 1 1 4 0 2 2 0 1 1-4 0M8 18a2 2 0 1 1 4 0 2 2 0 1 1-4 0M9 6.5l6 2M16 11l-5 5',
  addJoint:'M4 17a2.5 2.5 0 1 1 5 0 2.5 2.5 0 1 1-5 0M8 15l6-6m2-6v8m-4-4h8',
  insert:'M3 6l6 5m6 2 6 5M12 9a3 3 0 1 0 0 6 3 3 0 1 0 0-6',
  weights:'M3 18h18M6 14V9m6 5V4m6 10V7',
  spark:'m10 3 2 6 6 2-6 2-2 6-2-6-6-2 6-2zM19 2v5m-2.5-2.5h5M19 16v5m-2.5-2.5h5',
  close:'M6 6l12 12M6 18 18 6',
  export:'M12 15V3M7 8l5-5 5 5M4 14v6h16v-6',
  mouse:'M5 9a7 7 0 0 1 14 0v6a7 7 0 0 1-14 0V9ZM12 6v4'
};
export type Icon = keyof typeof paths;
export function icon(name:Icon){
  return '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[name]+'"/></svg>';
}
export const logo = '<svg aria-hidden="true" viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M3 17 10 6l8 15 7-11"/><g fill="#1d1e20"><circle cx="10" cy="6" r="3"/><circle cx="18" cy="21" r="3"/></g></svg>';
