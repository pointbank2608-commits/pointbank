const paths = {
  today: 'M3 10 12 3 21 10V21H15V14H9V21H3Z',
  games: 'M7 6H17Q20 6 21 12L22 17Q22 22 18 19L15 16H9L6 19Q2 22 2 17L3 12Q4 6 7 6ZM6 11H10M8 9V13M15 12H15.1M18 10H18.1',
  materials: 'M6 8V3H18V8M6 17H3V8H21V17H18M6 14H18V21H6ZM17 11H18',
  wordlists: 'M12 6Q7 3 2 5V19Q7 17 12 20 17 17 22 19V5Q17 3 12 6V20',
  lesson: 'M3 4H21V17H3ZM8 21H16M12 17V21M10 8 15 10.5 10 13Z',
  library: 'M2 5H10L13 8H22V20H2Z',
  class: 'M13 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0M2 21V19Q2 14 9 14T16 19V21M16 4Q22 8 16 12M18 15Q22 16 22 21',
  more: 'M4 12h.3m7.5 0h.3m7.5 0h.3',
  search: "M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0M15 15l6 6",
  star: "M12 2l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z",
  clock: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M12 7v5l3 2",
  spark: "M10 4q1 8 8 9-7 1-8 9-1-8-8-9 7-1 8-9ZM18 2v6m-3-3h6",
  swap: "M3 8h17l-4-4M21 16H4l4 4",
  play: "M6 3v18l15-9z",
 book:'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
 fold:'M3 6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2ZM15 4v16M8 9l3 3-3 3',
 left:'M14 6l-6 6 6 6',down:'M6 9l6 6 6-6',right:'M9 6l6 6-6 6',
 list:'M9 6h12M9 12h12M9 18h12M3 6h1M3 12h1M3 18h1',
 close:'M6 6l12 12M6 18 18 6'
}

export default function DiscoveryIcon({ name, size = 20 }: { name: keyof typeof paths; size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" fill={name === 'play' ? 'currentColor' : 'none'}
    stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.85" style={{ flexShrink: 0 }}>
    <path d={paths[name]} />
  </svg>;
}
