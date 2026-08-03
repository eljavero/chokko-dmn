import type { DmnModel, DmnDecision, DmnBKM } from '@chokko-dmn/dmn-parser';
import { parseExpression, parseUnaryTests } from '@chokko-dmn/feel-core';
import { CompiledRules, CompiledDecision, CompiledDecisionTable, CompiledRule, CompiledBKM } from './types';

/**
 * Compila un modelo DMN (AST de `@chokko-dmn/dmn-parser`) a un JSON de reglas
 * ejecutable por `@chokko-dmn/rules-runtime`. Cada expresion FEEL (input
 * expressions, unary tests, output entries, literal expressions) se parsea
 * aqui en tiempo de compilacion, de forma que el runtime solo evalua AST
 * ya validado.
 */
export function compile(model: DmnModel): CompiledRules {
  const inputNames = model.inputData.map(i => i.name);
  const decisionNames = model.decisions.map(d => d.name);
  const bkmNames = model.bkms.map(b => b.name);
  const knownNames = [...inputNames, ...decisionNames, ...bkmNames];

  const idToName = new Map<string, string>();
  model.inputData.forEach(i => idToName.set(i.id, i.name));
  model.decisions.forEach(d => idToName.set(d.id, d.name));
  model.bkms.forEach(b => idToName.set(b.id, b.name));

  const bkms: CompiledBKM[] = model.bkms.map(b => compileBKM(b, knownNames));

  const decisions: CompiledDecision[] = model.decisions.map(d =>
    compileDecision(d, knownNames, idToName)
  );

  return {
    id: model.id,
    name: model.name,
    namespace: model.namespace,
    inputs: model.inputData.map(i => ({ name: i.name, typeRef: i.typeRef })),
    bkms,
    decisions,
    evaluationOrder: topologicalOrder(decisions)
  };
}

function compileBKM(bkm: DmnBKM, modelKnownNames: string[]): CompiledBKM {
  const paramNames = bkm.parameters.map(p => p.name);
  const bkmKnownNames = [...paramNames, ...modelKnownNames];

  if (bkm.decisionTable) {
    const table = bkm.decisionTable;
    const inputs = table.inputs.map(inp => ({
      name: inp.label ?? inp.expressionText,
      expression: parseExpression(inp.expressionText, bkmKnownNames)
    }));
    const outputs = table.outputs.map(out => ({ name: out.name ?? out.label ?? 'Result' }));
    const outputNames = outputs.map(o => o.name);
    const rules: CompiledRule[] = table.rules.map(rule => ({
      id: rule.id,
      conditions: rule.inputEntries.map(entry => parseUnaryTests(entry, bkmKnownNames)),
      outputs: Object.fromEntries(
        rule.outputEntries.map((entry, idx) => [
          outputNames[idx] ?? `output_${idx}`,
          parseExpression(entry, bkmKnownNames)
        ])
      )
    }));
    return {
      id: bkm.id,
      name: bkm.name,
      parameters: paramNames,
      logic: { type: 'decisionTable', hitPolicy: table.hitPolicy, inputs, outputs, rules }
    };
  }

  if (bkm.literalExpression) {
    return {
      id: bkm.id,
      name: bkm.name,
      parameters: paramNames,
      logic: {
        type: 'literalExpression',
        expression: parseExpression(bkm.literalExpression.text, bkmKnownNames)
      }
    };
  }

  throw new Error(`BKM "${bkm.name}" no tiene logica soportada`);
}

function compileDecision(
  decision: DmnDecision,
  knownNames: string[],
  idToName: Map<string, string>
): CompiledDecision {
  const requires = [
    ...decision.requiredInputs.map(id => idToName.get(id) ?? id),
    ...decision.requiredDecisions.map(id => idToName.get(id) ?? id)
  ];

  if (decision.invocation) {
    const inv = decision.invocation;
    return {
      id: decision.id,
      name: decision.name,
      requires,
      logic: {
        type: 'invocation',
        bkmName: inv.bkmName,
        bindings: inv.bindings.map(b => ({
          paramName: b.paramName,
          expr: parseExpression(b.expressionText, knownNames)
        }))
      }
    };
  }

  if (decision.decisionTable) {
    const table = decision.decisionTable;

    const inputs = table.inputs.map(inp => ({
      name: inp.label ?? inp.expressionText,
      expression: parseExpression(inp.expressionText, knownNames)
    }));

    const outputs = table.outputs.map(out => ({ name: out.name ?? out.label ?? 'Result' }));
    const outputNames = outputs.map(o => o.name);

    const rules: CompiledRule[] = table.rules.map(rule => ({
      id: rule.id,
      conditions: rule.inputEntries.map(entry => parseUnaryTests(entry, knownNames)),
      outputs: Object.fromEntries(
        rule.outputEntries.map((entry, idx) => [
          outputNames[idx] ?? `output_${idx}`,
          parseExpression(entry, knownNames)
        ])
      )
    }));

    const logic: CompiledDecisionTable = {
      type: 'decisionTable',
      hitPolicy: table.hitPolicy,
      inputs,
      outputs,
      rules
    };

    return { id: decision.id, name: decision.name, requires, logic };
  }

  if (decision.literalExpression) {
    return {
      id: decision.id,
      name: decision.name,
      requires,
      logic: {
        type: 'literalExpression',
        expression: parseExpression(decision.literalExpression.text, knownNames)
      }
    };
  }

  throw new Error(
    `La decision "${decision.name}" no tiene logica soportada (se requiere decisionTable o literalExpression)`
  );
}

function topologicalOrder(decisions: CompiledDecision[]): string[] {
  const byName = new Map(decisions.map(d => [d.name, d]));
  const visited = new Set<string>();
  const order: string[] = [];

  function visit(name: string, stack: string[]) {
    if (visited.has(name)) return;
    if (stack.includes(name)) {
      throw new Error(`Dependencia circular detectada entre decisiones: ${[...stack, name].join(' -> ')}`);
    }
    const decision = byName.get(name);
    if (decision) {
      for (const dep of decision.requires) {
        if (byName.has(dep)) visit(dep, [...stack, name]);
      }
    }
    visited.add(name);
    order.push(name);
  }

  for (const d of decisions) visit(d.name, []);
  return order;
}
