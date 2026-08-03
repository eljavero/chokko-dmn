import { tokenize, Token, TokenType } from './lexer';
import { Expr, BinaryOperator } from './ast';

export const BUILTIN_FUNCTION_NAMES = [
  'string length', 'upper case', 'lower case', 'substring',
  'starts with', 'ends with', 'contains', 'list contains',
  'count', 'sum', 'min', 'max', 'mean', 'string', 'number', 'date', 'now'
];

class TokenStream {
  constructor(private tokens: Token[], private pos = 0) {}

  peek(offset = 0): Token {
    return this.tokens[this.pos + offset];
  }

  next(): Token {
    return this.tokens[this.pos++];
  }

  check(type: TokenType): boolean {
    return this.peek().type === type;
  }

  expect(type: TokenType): Token {
    const t = this.next();
    if (t.type !== type) {
      throw new Error(`FEEL: se esperaba ${type} pero se encontro ${t.type} en la posicion ${t.start}`);
    }
    return t;
  }
}

/**
 * Parsea una expresion FEEL (usada en output entries, decisiones con
 * literalExpression, y como los endpoints de comparaciones/rangos dentro
 * de un unary test).
 */
export function parseExpression(input: string, knownNames: string[] = []): Expr {
  const stream = new TokenStream(tokenize(input, [...knownNames, ...BUILTIN_FUNCTION_NAMES]));
  const expr = parseConditional(stream);
  stream.expect('EOF');
  return expr;
}

/** if / for / some / every — nivel de precedencia mas bajo */
function parseConditional(s: TokenStream): Expr {
  if (s.check('IF')) {
    s.next();
    const condition = parseOr(s);
    s.expect('THEN');
    const thenExpr = parseConditional(s);
    s.expect('ELSE');
    const elseExpr = parseConditional(s);
    return { type: 'Conditional', condition, then: thenExpr, else: elseExpr };
  }

  if (s.check('FOR')) {
    s.next();
    const varTok = s.expect('NAME');
    const varName = String(varTok.value);
    s.expect('IN');
    const domainStart = parseAdditive(s);
    if (s.check('DOTDOT')) {
      s.next();
      const rangeEnd = parseAdditive(s);
      s.expect('RETURN');
      const body = parseConditional(s);
      return { type: 'ForExpr', var: varName, domain: domainStart, rangeEnd, body };
    }
    s.expect('RETURN');
    const body = parseConditional(s);
    return { type: 'ForExpr', var: varName, domain: domainStart, body };
  }

  if (s.check('SOME')) {
    s.next();
    const varTok = s.expect('NAME');
    const varName = String(varTok.value);
    s.expect('IN');
    const domain = parseOr(s);
    s.expect('SATISFIES');
    const condition = parseConditional(s);
    return { type: 'SomeExpr', var: varName, domain, condition };
  }

  if (s.check('EVERY')) {
    s.next();
    const varTok = s.expect('NAME');
    const varName = String(varTok.value);
    s.expect('IN');
    const domain = parseOr(s);
    s.expect('SATISFIES');
    const condition = parseConditional(s);
    return { type: 'EveryExpr', var: varName, domain, condition };
  }

  return parseOr(s);
}

function parseOr(s: TokenStream): Expr {
  let left = parseAnd(s);
  while (s.check('OR')) {
    s.next();
    const right = parseAnd(s);
    left = { type: 'BinaryOp', op: 'or', left, right };
  }
  return left;
}

function parseAnd(s: TokenStream): Expr {
  let left = parseComparison(s);
  while (s.check('AND')) {
    s.next();
    const right = parseComparison(s);
    left = { type: 'BinaryOp', op: 'and', left, right };
  }
  return left;
}

const COMPARISON_OPS: Partial<Record<TokenType, BinaryOperator>> = {
  EQ: '=',
  NEQ: '!=',
  LT: '<',
  LTE: '<=',
  GT: '>',
  GTE: '>='
};

function parseComparison(s: TokenStream): Expr {
  let left = parseAdditive(s);
  const op = COMPARISON_OPS[s.peek().type];
  if (op) {
    s.next();
    const right = parseAdditive(s);
    left = { type: 'BinaryOp', op, left, right };
  }
  return left;
}

function parseAdditive(s: TokenStream): Expr {
  let left = parseMultiplicative(s);
  while (s.check('PLUS') || s.check('MINUS')) {
    const op = s.next().type === 'PLUS' ? '+' : '-';
    const right = parseMultiplicative(s);
    left = { type: 'BinaryOp', op, left, right };
  }
  return left;
}

function parseMultiplicative(s: TokenStream): Expr {
  let left = parseUnary(s);
  while (s.check('STAR') || s.check('SLASH')) {
    const op = s.next().type === 'STAR' ? '*' : '/';
    const right = parseUnary(s);
    left = { type: 'BinaryOp', op, left, right };
  }
  return left;
}

function parseUnary(s: TokenStream): Expr {
  if (s.check('MINUS')) {
    s.next();
    return { type: 'Negation', operand: parseUnary(s) };
  }
  if (s.check('NOT')) {
    s.next();
    s.expect('LPAREN');
    const operand = parseOr(s);
    s.expect('RPAREN');
    return { type: 'Negation', operand };
  }
  return parsePostfix(s);
}

/** Acceso de ruta: expr.campo (p. ej. MiDecision.Total) */
function parsePostfix(s: TokenStream): Expr {
  let expr = parsePrimary(s);
  while (s.check('DOT')) {
    s.next();
    const field = s.expect('NAME');
    expr = { type: 'PathAccess', object: expr, field: String(field.value) };
  }
  return expr;
}

function parsePrimary(s: TokenStream): Expr {
  const t = s.peek();
  switch (t.type) {
    case 'NUMBER':
      s.next();
      return { type: 'Number', value: t.value as number };
    case 'STRING':
      s.next();
      return { type: 'String', value: t.value as string };
    case 'BOOLEAN':
      s.next();
      return { type: 'Boolean', value: t.value as boolean };
    case 'NULL':
      s.next();
      return { type: 'Null' };
    case 'LPAREN': {
      s.next();
      const expr = parseOr(s);
      s.expect('RPAREN');
      return expr;
    }
    case 'LBRACKET': {
      s.next();
      const items: Expr[] = [];
      if (!s.check('RBRACKET')) {
        items.push(parseOr(s));
        while (s.check('COMMA')) {
          s.next();
          items.push(parseOr(s));
        }
      }
      s.expect('RBRACKET');
      return { type: 'List', items };
    }
    case 'LBRACE': {
      s.next();
      const entries: Array<{ key: string; value: Expr }> = [];
      if (!s.check('RBRACE')) {
        const k0 = s.expect('NAME');
        s.expect('COLON');
        const v0 = parseConditional(s);
        entries.push({ key: String(k0.value), value: v0 });
        while (s.check('COMMA')) {
          s.next();
          const k = s.expect('NAME');
          s.expect('COLON');
          const v = parseConditional(s);
          entries.push({ key: String(k.value), value: v });
        }
      }
      s.expect('RBRACE');
      return { type: 'Context', entries };
    }
    case 'NAME': {
      s.next();
      const name = t.value as string;
      if (s.check('LPAREN')) {
        s.next();
        const args: Expr[] = [];
        if (!s.check('RPAREN')) {
          args.push(parseOr(s));
          while (s.check('COMMA')) {
            s.next();
            args.push(parseOr(s));
          }
        }
        s.expect('RPAREN');
        return { type: 'FunctionCall', name, args };
      }
      return { type: 'Name', name };
    }
    default:
      throw new Error(`FEEL: token inesperado ${t.type} en la posicion ${t.start}`);
  }
}
