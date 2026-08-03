export type TokenType =
  | 'NUMBER' | 'STRING' | 'NAME' | 'BOOLEAN' | 'NULL'
  | 'LPAREN' | 'RPAREN' | 'LBRACKET' | 'RBRACKET' | 'LBRACE' | 'RBRACE'
  | 'COMMA' | 'DOTDOT' | 'DOT' | 'COLON'
  | 'PLUS' | 'MINUS' | 'STAR' | 'SLASH'
  | 'EQ' | 'NEQ' | 'LTE' | 'LT' | 'GTE' | 'GT'
  | 'AND' | 'OR' | 'NOT'
  | 'IF' | 'THEN' | 'ELSE'
  | 'FOR' | 'IN' | 'RETURN'
  | 'SOME' | 'EVERY' | 'SATISFIES'
  | 'EOF';

export interface Token {
  type: TokenType;
  value?: string | number | boolean;
  start: number;
}

const KEYWORD_TOKENS: Record<string, TokenType> = {
  true: 'BOOLEAN',
  false: 'BOOLEAN',
  null: 'NULL',
  and: 'AND',
  or: 'OR',
  not: 'NOT',
  if: 'IF',
  then: 'THEN',
  else: 'ELSE',
  for: 'FOR',
  in: 'IN',
  return: 'RETURN',
  some: 'SOME',
  every: 'EVERY',
  satisfies: 'SATISFIES'
};

function isIdentStart(ch: string): boolean {
  return /[A-Za-z_]/.test(ch);
}

function isIdentPart(ch: string): boolean {
  return /[A-Za-z0-9_]/.test(ch);
}

/**
 * Tokeniza una expresion FEEL. `knownNames` debe incluir todas las
 * variables validas en el contexto (inputs, decisiones previas) y los
 * nombres de funciones built-in con espacios (ej. "string length"), para
 * poder reconocer identificadores multi-palabra sin ambiguedad.
 */
export function tokenize(input: string, knownNames: string[] = []): Token[] {
  const names = [...knownNames].sort((a, b) => b.length - a.length);
  const tokens: Token[] = [];
  let i = 0;
  const n = input.length;

  while (i < n) {
    const ch = input[i];

    if (/\s/.test(ch)) {
      i++;
      continue;
    }

    if (isIdentStart(ch)) {
      let matched: string | null = null;
      for (const name of names) {
        if (input.startsWith(name, i)) {
          const after = input[i + name.length];
          if (after === undefined || !isIdentPart(after)) {
            matched = name;
            break;
          }
        }
      }
      if (matched) {
        tokens.push({ type: 'NAME', value: matched, start: i });
        i += matched.length;
        continue;
      }

      let j = i + 1;
      while (j < n && isIdentPart(input[j])) j++;
      const word = input.slice(i, j);
      const lower = word.toLowerCase();
      if (lower in KEYWORD_TOKENS) {
        const type = KEYWORD_TOKENS[lower];
        tokens.push({
          type,
          value: type === 'BOOLEAN' ? lower === 'true' : undefined,
          start: i
        });
      } else {
        tokens.push({ type: 'NAME', value: word, start: i });
      }
      i = j;
      continue;
    }

    if (/[0-9]/.test(ch)) {
      let j = i + 1;
      while (j < n && /[0-9]/.test(input[j])) j++;
      if (input[j] === '.' && /[0-9]/.test(input[j + 1] ?? '')) {
        j++;
        while (j < n && /[0-9]/.test(input[j])) j++;
      }
      tokens.push({ type: 'NUMBER', value: parseFloat(input.slice(i, j)), start: i });
      i = j;
      continue;
    }

    if (ch === '"') {
      let j = i + 1;
      let out = '';
      while (j < n && input[j] !== '"') {
        if (input[j] === '\\' && j + 1 < n) {
          const next = input[j + 1];
          out += next === 'n' ? '\n' : next === 't' ? '\t' : next;
          j += 2;
        } else {
          out += input[j];
          j++;
        }
      }
      tokens.push({ type: 'STRING', value: out, start: i });
      i = j + 1;
      continue;
    }

    if (ch === '.' && input[i + 1] === '.') {
      tokens.push({ type: 'DOTDOT', start: i });
      i += 2;
      continue;
    }
    if (ch === '.') {
      tokens.push({ type: 'DOT', start: i });
      i++;
      continue;
    }
    if (ch === ':') {
      tokens.push({ type: 'COLON', start: i });
      i++;
      continue;
    }
    if (ch === '<' && input[i + 1] === '=') {
      tokens.push({ type: 'LTE', start: i });
      i += 2;
      continue;
    }
    if (ch === '>' && input[i + 1] === '=') {
      tokens.push({ type: 'GTE', start: i });
      i += 2;
      continue;
    }
    if (ch === '!' && input[i + 1] === '=') {
      tokens.push({ type: 'NEQ', start: i });
      i += 2;
      continue;
    }

    const single: Record<string, TokenType> = {
      '(': 'LPAREN',
      ')': 'RPAREN',
      '[': 'LBRACKET',
      ']': 'RBRACKET',
      '{': 'LBRACE',
      '}': 'RBRACE',
      ',': 'COMMA',
      '+': 'PLUS',
      '-': 'MINUS',
      '*': 'STAR',
      '/': 'SLASH',
      '=': 'EQ',
      '<': 'LT',
      '>': 'GT'
    };
    if (ch in single) {
      tokens.push({ type: single[ch], start: i });
      i++;
      continue;
    }

    throw new Error(`FEEL: caracter inesperado '${ch}' en la posicion ${i} de: ${input}`);
  }

  tokens.push({ type: 'EOF', start: n });
  return tokens;
}
