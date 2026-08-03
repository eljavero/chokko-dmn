type BuiltinFn = (...args: any[]) => any;

function toArray(value: any): any[] {
  return Array.isArray(value) ? value : [value];
}

function collect(args: any[]): any[] {
  if (args.length === 1 && Array.isArray(args[0])) return args[0];
  return args;
}

export const BUILTINS: Record<string, BuiltinFn> = {
  string: (v: any) => String(v),
  number: (v: any) => Number(v),
  'string length': (s: string) => s.length,
  'upper case': (s: string) => s.toUpperCase(),
  'lower case': (s: string) => s.toLowerCase(),
  substring: (s: string, start: number, length?: number) => {
    const from = start >= 1 ? start - 1 : s.length + start;
    return length === undefined ? s.slice(from) : s.slice(from, from + length);
  },
  'starts with': (s: string, match: string) => s.startsWith(match),
  'ends with': (s: string, match: string) => s.endsWith(match),
  contains: (s: string, match: string) => s.includes(match),
  'list contains': (list: any, element: any) => toArray(list).includes(element),
  count: (...args: any[]) => collect(args).length,
  sum: (...args: any[]) => collect(args).reduce((a, b) => a + b, 0),
  min: (...args: any[]) => Math.min(...collect(args)),
  max: (...args: any[]) => Math.max(...collect(args)),
  mean: (...args: any[]) => {
    const arr = collect(args);
    return arr.reduce((a, b) => a + b, 0) / arr.length;
  },
  date: (s: string) => new Date(s),
  now: () => new Date()
};
