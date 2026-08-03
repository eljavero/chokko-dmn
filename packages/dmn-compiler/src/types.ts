import type { Expr, UnaryTests } from '@chokko-dmn/feel-core';


export interface CompiledDecisionTableInput {
  /** Nombre usado como clave al mostrar/depurar la columna. */
  name: string;
  /** Expresion FEEL que produce el valor a testear (normalmente una referencia simple a una variable). */
  expression: Expr;
}

export interface CompiledDecisionTableOutput {
  name: string;
}

export interface CompiledRule {
  id: string;
  /** Una entrada por columna de input, en el mismo orden que `inputs[]`. */
  conditions: UnaryTests[];
  /** Expresion de salida por nombre de output. */
  outputs: Record<string, Expr>;
}

export interface CompiledDecisionTable {
  type: 'decisionTable';
  hitPolicy: string;
  inputs: CompiledDecisionTableInput[];
  outputs: CompiledDecisionTableOutput[];
  rules: CompiledRule[];
}

export interface CompiledLiteralExpression {
  type: 'literalExpression';
  expression: Expr;
}

export interface CompiledInvocationBinding {
  paramName: string;
  expr: Expr;
}

export interface CompiledInvocation {
  type: 'invocation';
  bkmName: string;
  bindings: CompiledInvocationBinding[];
}

export interface CompiledBKM {
  id: string;
  name: string;
  parameters: string[];
  logic: CompiledDecisionTable | CompiledLiteralExpression;
}

export interface CompiledDecision {
  id: string;
  name: string;
  /** Nombres de inputData/decisiones requeridas por esta decision. */
  requires: string[];
  logic: CompiledDecisionTable | CompiledLiteralExpression | CompiledInvocation;
}

export interface CompiledRules {
  id: string;
  name: string;
  namespace: string;
  inputs: { name: string; typeRef: string }[];
  bkms: CompiledBKM[];
  decisions: CompiledDecision[];
  /** Nombres de decisiones en orden topologico de evaluacion. */
  evaluationOrder: string[];
}
