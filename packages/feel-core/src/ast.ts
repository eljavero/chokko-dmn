/**
 * AST de expresiones FEEL (subconjunto pragmatico soportado por Chokko DMN).
 * No implementa el 100% de la especificacion FEEL de OMG DMN 1.5: cubre
 * literales, aritmetica, comparaciones, and/or/not, listas, intervalos,
 * llamadas a funciones y referencias a variables (incluyendo nombres con
 * espacios, ej. "Customer Status").
 */

export type Expr =
  | { type: 'Null' }
  | { type: 'Boolean'; value: boolean }
  | { type: 'Number'; value: number }
  | { type: 'String'; value: string }
  | { type: 'Name'; name: string }
  | { type: 'Negation'; operand: Expr }
  | { type: 'BinaryOp'; op: BinaryOperator; left: Expr; right: Expr }
  | { type: 'FunctionCall'; name: string; args: Expr[] }
  | { type: 'List'; items: Expr[] }
  | { type: 'Conditional'; condition: Expr; then: Expr; else: Expr }
  | { type: 'Context'; entries: Array<{ key: string; value: Expr }> }
  | { type: 'PathAccess'; object: Expr; field: string }
  | { type: 'ForExpr'; var: string; domain: Expr; rangeEnd?: Expr; body: Expr }
  | { type: 'SomeExpr'; var: string; domain: Expr; condition: Expr }
  | { type: 'EveryExpr'; var: string; domain: Expr; condition: Expr };

export type BinaryOperator =
  | '+' | '-' | '*' | '/'
  | '=' | '!=' | '<' | '<=' | '>' | '>='
  | 'and' | 'or';

export type CompareOperator = '<' | '<=' | '>' | '>=';

export type UnaryTest =
  | { type: 'Any' }
  | { type: 'Not'; tests: UnaryTest[] }
  | { type: 'Equals'; expr: Expr }
  | { type: 'Compare'; op: CompareOperator; expr: Expr }
  | { type: 'Range'; lowClosed: boolean; low: Expr; highClosed: boolean; high: Expr };

export type UnaryTests = UnaryTest[];
