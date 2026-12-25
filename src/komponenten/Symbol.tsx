const PFADE = {
  start: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z',
  rezepte: 'M12 6c-2-1.5-5-2-8-1.5V19c3-.5 6 0 8 1.5 2-1.5 5-2 8-1.5V4.5c-3-.5-6 0-8 1.5zM12 6v14.5',
  woche: 'M4 6h16v14H4zM4 10.5h16M8 3.5v4M16 3.5v4',
  einkauf: 'M4 9h16l-1.8 11H5.8zM8.5 9l2-5M15.5 9l-2-5M9.5 13v3.5M14.5 13v3.5',
  kuehlschrank: 'M6 3h12v18H6zM6 10h12M9 6v1.5M9 13v3',
  einstellungen: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4',
  mikrofon: 'M9 11V6a3 3 0 0 1 6 0v5a3 3 0 0 1-6 0zM5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21',
  zurueck: 'M15 5l-7 7 7 7',
  vor: 'M9 5l7 7-7 7',
}

export type SymbolName = keyof typeof PFADE

export function Symbol({ name }: { name: SymbolName }) {
  return (
    <svg className="symbol" viewBox="0 0 24 24" aria-hidden="true">
      <path d={PFADE[name]} />
    </svg>
  )
}
