import { evaluate, evaluateUnaryTests } from '@chokko-dmn/feel-core';
import type { FeelContext } from '@chokko-dmn/feel-core';
import type { CompiledRules, CompiledDecision, CompiledDecisionTable, CompiledRule, CompiledBKM } from '@chokko-dmn/dmn-compiler';

export class DecisionEvaluationError extends Error {}

/**
 * Motor de ejecucion de reglas: dado un `compiled-rules.json` (generado por
 * `@chokko-dmn/dmn-compiler`), evalua las decisiones en orden topologico y
 * aplica la hit policy de cada tabla de decision. Su unica dependencia en
 * tiempo de ejecucion es `@chokko-dmn/feel-core` (el tipo `CompiledRules` de
 * `@chokko-dmn/dmn-compiler` se importa solo como `import type`, se borra en
 * la compilacion y no se incluye en el bundle del Lambda).
 */
export class RulesEngine {
  private readonly bkmByName: Map<string, CompiledBKM>;

  constructor(private readonly rules: CompiledRules) {
    this.bkmByName = new Map((rules.bkms ?? []).map(b => [b.name, b]));
  }

  /**
   * Evalua todas las decisiones en orden topologico. Si se indica
   * `decisionName`, devuelve solo el resultado de esa decision; si no, se
   * devuelve un objeto con el resultado de todas las decisiones.
   */
  evaluate(input: Record<string, any>, decisionName?: string): any {
    const scope: FeelContext = { ...input };
    const byName = new Map(this.rules.decisions.map(d => [d.name, d]));

    for (const name of this.rules.evaluationOrder) {
      const decision = byName.get(name);
      if (!decision) continue;
      scope[name] = this.evaluateDecision(decision, scope);
    }

    if (decisionName) {
      if (!(decisionName in scope)) {
        throw new DecisionEvaluationError(`Decision no encontrada: "${decisionName}"`);
      }
      return scope[decisionName];
    }

    const results: Record<string, any> = {};
    for (const name of this.rules.evaluationOrder) results[name] = scope[name];
    return results;
  }

  private evaluateDecision(decision: CompiledDecision, scope: FeelContext): any {
    if (decision.logic.type === 'literalExpression') {
      return evaluate(decision.logic.expression, scope);
    }
    if (decision.logic.type === 'invocation') {
      const inv = decision.logic;
      const bkm = this.bkmByName.get(inv.bkmName);
      if (!bkm) throw new DecisionEvaluationError(`BKM no encontrado: "${inv.bkmName}"`);
      const localScope: FeelContext = { ...scope };
      for (const binding of inv.bindings) {
        localScope[binding.paramName] = evaluate(binding.expr, scope);
      }
      if (bkm.logic.type === 'literalExpression') {
        return evaluate(bkm.logic.expression, localScope);
      }
      return this.evaluateDecisionTable(bkm.logic, localScope, bkm.name);
    }
    return this.evaluateDecisionTable(decision.logic, scope, decision.name);
  }

  private evaluateDecisionTable(table: CompiledDecisionTable, scope: FeelContext, decisionName: string): any {
    const matches = table.rules.filter(rule =>
      rule.conditions.every((unaryTests, colIdx) => {
        const inputDef = table.inputs[colIdx];
        const value = evaluate(inputDef.expression, scope);
        return evaluateUnaryTests(unaryTests, value, scope);
      })
    );

    const singleOutput = table.outputs.length === 1;

    switch (table.hitPolicy) {
      case 'UNIQUE':
        if (matches.length > 1) {
          throw new DecisionEvaluationError(
            `Hit policy UNIQUE violada en la decision "${decisionName}": ${matches.length} reglas coinciden.`
          );
        }
        return this.buildOutput(matches[0], table, scope, singleOutput);
      case 'FIRST':
      case 'ANY':
        return this.buildOutput(matches[0], table, scope, singleOutput);
      case 'COLLECT':
        return matches.map(rule => this.buildOutput(rule, table, scope, singleOutput));
      default:
        // Hit policy no soportada: se comporta como FIRST.
        return this.buildOutput(matches[0], table, scope, singleOutput);
    }
  }

  private buildOutput(
    rule: CompiledRule | undefined,
    table: CompiledDecisionTable,
    scope: FeelContext,
    singleOutput: boolean
  ): any {
    if (!rule) return null;
    const result: Record<string, any> = {};
    for (const output of table.outputs) {
      result[output.name] = evaluate(rule.outputs[output.name], scope);
    }
    return singleOutput ? result[table.outputs[0].name] : result;
  }
}
