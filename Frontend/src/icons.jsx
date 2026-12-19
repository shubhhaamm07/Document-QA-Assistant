const paths = {
  book: <><path d="M12 6.4C9.1 4.4 6 4 3 5v14c3-1 6.1-.6 9 1.4 2.9-2 6-2.4 9-1.4V5c-3-1-6.1-.6-9 1.4Z"/><path d="M12 6.4v14M6 8.5c1.2-.1 2.3.1 3.2.5m5.6 0c.9-.4 2-.6 3.2-.5"/></>,
  arrow: <><path d="M4 12h15m-6-6 6 6-6 6"/></>,
  diagonal: <><path d="M7 17 17 7M7 7h10v10"/></>,
  upload: <><path d="M12 16V4m-5 5 5-5 5 5M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/></>,
  file: <><path d="M6 3h8l4 4v14H6z"/><path d="M14 3v5h4M9 13h6m-6 4h5"/></>,
  ask: <><path d="M20 11.5a7.5 7.5 0 0 1-7.5 7.5H5l1.4-3.4A7.5 7.5 0 1 1 20 11.5Z"/><path d="M10.5 9.5a2 2 0 1 1 3.2 1.6c-.8.6-1.2 1-1.2 1.6m0 2.6h.01"/></>,
  search: <><circle cx="10.5" cy="10.5" r="5.5"/><path d="m15 15 5 5"/></>,
  send: <><path d="M12 19V5m-6 6 6-6 6 6"/></>,
  check: <path d="m5 12 5 5L20 7"/>,
  close: <path d="m6 6 12 12M18 6 6 18"/>,
  copy: <><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></>,
  refresh: <><path d="M20 10a8 8 0 1 0-2 8m2-13v5h-5"/></>,
  quotes: <><path d="M10 7H5v6h5V7Zm0 6c0 2-1 4-3 5m12-11h-5v6h5V7Zm0 6c0 2-1 4-3 5"/></>,
}

export default function Icon({ name, size = 20 }) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">{paths[name]}</svg>
}
