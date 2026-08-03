import { Expr, UnaryTest, UnaryTests } from './ast';

/**
 * Reconstruye una representacion textual FEEL a partir del AST, usada por
 * componentes de documentacion/portal para mostrar las reglas de forma
 * legible (no es necesariamente identica al texto FEEL original, pero es
 * semanticamente equivalente).
 */
export function stringifyExpr(expr: Expr): string {
  switch (expr.type) {
    case 'Null':
      return 'null';
    case 'Boolean':
      return String(expr.value);
    case 'Number':
      return String(expr.value);
    case 'String':
      return `"${expr.value.replace(/"/g, '\\"')}"`;
    case 'Name':
      return expr.name;
    case 'Negation':
      return `-${stringifyExpr(expr.operand)}`;
    case 'BinaryOp':
      return `${stringifyExpr(expr.left)} ${expr.op} ${stringifyExpr(expr.right)}`;
    case 'FunctionCall':
      return `${expr.name}(${expr.args.map(stringifyExpr).join(', ')})`;
    case 'List':
      return `[${expr.items.map(stringifyExpr).join(', ')}]`;
    case 'Conditional':
      return `if ${stringifyExpr(expr.condition)} then ${stringifyExpr(expr.then)} else ${stringifyExpr(expr.else)}`;
    case 'Context':
      return `{ ${expr.entries.map(e => `${e.key}: ${stringifyExpr(e.value)}`).join(', ')} }`;
    case 'PathAccess':
      return `${stringifyExpr(expr.object)}.${expr.field}`;
    case 'ForExpr': {
      const domain = expr.rangeEnd
        ? `${stringifyExpr(expr.domain)}..${stringifyExpr(expr.rangeEnd)}`
        : stringifyExpr(expr.domain);
      return `for ${expr.var} in ${domain} return ${stringifyExpr(expr.body)}`;
    }
    case 'SomeExpr':
      return `some ${expr.var} in ${stringifyExpr(expr.domain)} satisfies ${stringifyExpr(expr.condition)}`;
    case 'EveryExpr':
      return `every ${expr.var} in ${stringifyExpr(expr.domain)} satisfies ${stringifyExpr(expr.condition)}`;
  }
}

export function stringifyUnaryTest(test: UnaryTest): string {
  switch (test.type) {
    case 'Any':
      return '-';
    case 'Not':
      return `not(${test.tests.map(stringifyUnaryTest).join(', ')})`;
    case 'Equals':
      return stringifyExpr(test.expr);
    case 'Compare':
      return `${test.op} ${stringifyExpr(test.expr)}`;
    case 'Range': {
      const lowBracket = test.lowClosed ? '[' : '(';
      const highBracket = test.highClosed ? ']' : ')';
      return `${lowBracket}${stringifyExpr(test.low)}..${stringifyExpr(test.high)}${highBracket}`;
    }
  }
}

export function stringifyUnaryTests(tests: UnaryTests): string {
  return tests.map(stringifyUnaryTest).join(', ');
}
