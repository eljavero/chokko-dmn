import { Expr, UnaryTest } from './ast';
import { BUILTINS } from './functions';

export type FeelContext = Record<string, any>;

export class FeelEvaluationError extends Error {}

function toBool(v: any): boolean {
  return v === true;
}

function feelEquals(a: any, b: any): boolean {
  if (a instanceof Date && b instanceof Date) return a.getTime() === b.getTime();
  return a === b;
}

export function evaluate(expr: Expr, ctx: FeelContext): any {
  switch (expr.type) {
    case 'Null':
      return null;
    case 'Boolean':
      return expr.value;
    case 'Number':
      return expr.value;
    case 'String':
      return expr.value;
    case 'Name':
      if (!(expr.name in ctx)) {
        throw new FeelEvaluationError(`Variable no definida en el contexto: "${expr.name}"`);
      }
      return ctx[expr.name];
    case 'Negation': {
      const v = evaluate(expr.operand, ctx);
      return typeof v === 'boolean' ? !v : -v;
    }
    case 'List':
      return expr.items.map(item => evaluate(item, ctx));
    case 'Conditional':
      return toBool(evaluate(expr.condition, ctx))
        ? evaluate(expr.then, ctx)
        : evaluate(expr.else, ctx);
    case 'Context': {
      const obj: Record<string, any> = {};
      for (const { key, value } of expr.entries) {
        obj[key] = evaluate(value, ctx);
      }
      return obj;
    }
    case 'PathAccess': {
      const obj = evaluate(expr.object, ctx);
      if (obj === null || obj === undefined) return null;
      return obj[expr.field] ?? null;
    }
    case 'ForExpr': {
      const items = iterDomain(expr, ctx);
      return items.map(item => evaluate(expr.body, { ...ctx, [expr.var]: item }));
    }
    case 'SomeExpr': {
      const items = iterDomain(expr, ctx);
      return items.some(item => toBool(evaluate(expr.condition, { ...ctx, [expr.var]: item })));
    }
    case 'EveryExpr': {
      const items = iterDomain(expr, ctx);
      return items.every(item => toBool(evaluate(expr.condition, { ...ctx, [expr.var]: item })));
    }
    case 'FunctionCall': {
      const fn = BUILTINS[expr.name];
      if (!fn) throw new FeelEvaluationError(`Funcion no soportada: "${expr.name}"`);
      const args = expr.args.map(a => evaluate(a, ctx));
      return fn(...args);
    }
    case 'BinaryOp': {
      if (expr.op === 'and') return toBool(evaluate(expr.left, ctx)) && toBool(evaluate(expr.right, ctx));
      if (expr.op === 'or') return toBool(evaluate(expr.left, ctx)) || toBool(evaluate(expr.right, ctx));
      const left = evaluate(expr.left, ctx);
      const right = evaluate(expr.right, ctx);
      switch (expr.op) {
        case '+':
          return left + right;
        case '-':
          return left - right;
        case '*':
          return left * right;
        case '/':
          return left / right;
        case '=':
          return feelEquals(left, right);
        case '!=':
          return !feelEquals(left, right);
        case '<':
          return left < right;
        case '<=':
          return left <= right;
        case '>':
          return left > right;
        case '>=':
          return left >= right;
      }
    }
  }
  throw new FeelEvaluationError(`Nodo AST no soportado: ${(expr as any).type}`);
}

/** Expande el dominio de un ForExpr/SomeExpr/EveryExpr a un array iterable. */
function iterDomain(expr: { domain: Expr; rangeEnd?: Expr }, ctx: FeelContext): any[] {
  if ('rangeEnd' in expr && expr.rangeEnd !== undefined) {
    const lo = evaluate(expr.domain, ctx);
    const hi = evaluate(expr.rangeEnd, ctx);
    if (typeof lo === 'number' && typeof hi === 'number') {
      const result: number[] = [];
      for (let v = lo; v <= hi; v++) result.push(v);
      return result;
    }
  }
  const val = evaluate(expr.domain, ctx);
  return Array.isArray(val) ? val : [val];
}

export function evaluateUnaryTests(tests: UnaryTest[], value: any, ctx: FeelContext): boolean {
  return tests.some(t => evaluateUnaryTest(t, value, ctx));
}

function evaluateUnaryTest(test: UnaryTest, value: any, ctx: FeelContext): boolean {
  switch (test.type) {
    case 'Any':
      return true;
    case 'Not':
      return !test.tests.some(t => evaluateUnaryTest(t, value, ctx));
    case 'Equals':
      return feelEquals(value, evaluate(test.expr, ctx));
    case 'Compare': {
      const bound = evaluate(test.expr, ctx);
      switch (test.op) {
        case '<':
          return value < bound;
        case '<=':
          return value <= bound;
        case '>':
          return value > bound;
        case '>=':
          return value >= bound;
      }
      break;
    }
    case 'Range': {
      const low = evaluate(test.low, ctx);
      const high = evaluate(test.high, ctx);
      const lowOk = test.lowClosed ? value >= low : value > low;
      const highOk = test.highClosed ? value <= high : value < high;
      return lowOk && highOk;
    }
  }
  return false;
}
