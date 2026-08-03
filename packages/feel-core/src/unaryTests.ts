import { UnaryTest, CompareOperator } from './ast';
import { parseExpression } from './parser';

/**
 * Divide una cadena en partes separadas por `sep`, respetando el anidamiento
 * de (), [] y las cadenas entre comillas dobles. Se usa tanto para separar
 * los unary tests de una lista ("a, b, c") como los limites de un rango
 * ("low..high").
 */
function splitTopLevel(text: string, sep: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let inString = false;
  let current = '';

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];

    if (inString) {
      current += ch;
      if (ch === '"' && text[i - 1] !== '\\') inString = false;
      continue;
    }
    if (ch === '"') {
      inString = true;
      current += ch;
      continue;
    }
    if (ch === '(' || ch === '[') depth++;
    if (ch === ')' || ch === ']') depth--;

    if (depth === 0 && text.startsWith(sep, i)) {
      parts.push(current);
      current = '';
      i += sep.length - 1;
      continue;
    }

    current += ch;
  }
  parts.push(current);
  return parts.map(p => p.trim()).filter(p => p.length > 0);
}

const COMPARE_PREFIXES: [string, CompareOperator][] = [
  ['<=', '<='],
  ['>=', '>='],
  ['<', '<'],
  ['>', '>']
];

/**
 * Parsea el texto de una celda de entrada de una tabla de decision DMN
 * (unary tests), por ejemplo: `"Gold"`, `< 100`, `[100..500]`, `not("A","B")`,
 * o `-` (cualquier valor). El resultado es una lista de UnaryTest unidos
 * por OR (tal como especifica FEEL para las listas separadas por coma).
 */
export function parseUnaryTests(text: string, knownNames: string[] = []): UnaryTest[] {
  const trimmed = text.trim();
  if (trimmed === '-' || trimmed === '') return [{ type: 'Any' }];

  const parts = splitTopLevel(trimmed, ',');
  return parts.map(part => parseSingleUnaryTest(part, knownNames));
}

function parseSingleUnaryTest(text: string, knownNames: string[]): UnaryTest {
  const trimmed = text.trim();

  const notMatch = /^not\s*\((.*)\)$/s.exec(trimmed);
  if (notMatch) {
    return { type: 'Not', tests: parseUnaryTests(notMatch[1], knownNames) };
  }

  if (
    (trimmed.startsWith('[') || trimmed.startsWith('(')) &&
    (trimmed.endsWith(']') || trimmed.endsWith(')'))
  ) {
    const lowClosed = trimmed.startsWith('[');
    const highClosed = trimmed.endsWith(']');
    const inner = trimmed.slice(1, -1);
    const bounds = splitTopLevel(inner, '..');
    if (bounds.length === 2) {
      return {
        type: 'Range',
        lowClosed,
        low: parseExpression(bounds[0], knownNames),
        highClosed,
        high: parseExpression(bounds[1], knownNames)
      };
    }
  }

  for (const [prefix, op] of COMPARE_PREFIXES) {
    if (trimmed.startsWith(prefix)) {
      return { type: 'Compare', op, expr: parseExpression(trimmed.slice(prefix.length), knownNames) };
    }
  }

  return { type: 'Equals', expr: parseExpression(trimmed, knownNames) };
}
