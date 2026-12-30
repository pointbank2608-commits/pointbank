export function convert(record: {id: string; block?: unknown; name?: string; kind?: string; items?: unknown[]}, grammar?: boolean): {
  label: string; id: string; count: number
} & ({category:'grammar'; rows:{q:string;a:string;b:string;c?:string;why?:string}[]} | {category:'word'|'sentence'; rows:[string,string][]})
