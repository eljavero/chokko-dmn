import { XMLParser } from 'fast-xml-parser';
import {
  DmnModel,
  DmnDecision,
  DmnInputData,
  DmnDecisionTable,
  DmnDecisionTableRule,
  DmnBKM,
  DmnBKMParameter
} from './types';

const parserOptions = {
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  removeNSPrefix: true,
  textNodeName: '#text',
  trimValues: true,
  parseTagValue: false,
  parseAttributeValue: false
};

function asArray<T>(value: T | T[] | undefined): T[] {
  if (value === undefined) return [];
  return Array.isArray(value) ? value : [value];
}

function textOf(node: any): string {
  if (node === undefined || node === null) return '';
  if (typeof node === 'string') return node;
  if (typeof node === 'object' && '#text' in node) return String(node['#text']);
  return String(node);
}

/**
 * Parsea el XML de un archivo `.dmn` (estandar OMG DMN, tal como lo produce
 * Apache KIE DMN Editor) a un AST JSON tipado. Solo soporta `inputData` y
 * `decision` (con `decisionTable` o `literalExpression`); no interpreta el
 * diagrama (DMNDI), que se ignora a proposito.
 */
export function parseDmn(xml: string): DmnModel {
  const parser = new XMLParser(parserOptions);
  const doc = parser.parse(xml);
  const defs = doc.definitions;
  if (!defs) {
    throw new Error('DMN invalido: no se encontro el elemento <definitions>');
  }

  const inputData: DmnInputData[] = asArray(defs.inputData).map(
    (n: any): DmnInputData => ({
      id: n['@_id'],
      name: n['@_name'],
      typeRef: n.variable?.['@_typeRef'] ?? 'Any'
    })
  );

  const bkms: DmnBKM[] = asArray(defs.businessKnowledgeModel).map((n: any): DmnBKM => {
    const encapsulated = n.encapsulatedLogic ?? {};
    const parameters: DmnBKMParameter[] = asArray(encapsulated.formalParameter).map((fp: any) => ({
      id: fp['@_id'] ?? '',
      name: fp['@_name'],
      typeRef: fp['@_typeRef'] ?? 'Any'
    }));
    const bkm: DmnBKM = {
      id: n['@_id'],
      name: n['@_name'],
      parameters
    };
    if (encapsulated.decisionTable) {
      bkm.decisionTable = parseDecisionTable(encapsulated.decisionTable);
    } else if (encapsulated.literalExpression) {
      bkm.literalExpression = { text: textOf(encapsulated.literalExpression.text) };
    }
    return bkm;
  });

  // Mapa id -> nombre de BKM, para resolver invocaciones que no incluyen
  // el nombre inline (formato KIE: el nombre está solo en knowledgeRequirement)
  const bkmIdToName = new Map<string, string>(bkms.map(b => [b.id, b.name]));

  const decisions: DmnDecision[] = asArray(defs.decision).map((n: any): DmnDecision => {
    const requirements = asArray(n.informationRequirement);
    const requiredInputs = requirements
      .map((ir: any) => ir.requiredInput?.['@_href'])
      .filter(Boolean)
      .map((href: string) => href.replace('#', ''));
    const requiredDecisions = requirements
      .map((ir: any) => ir.requiredDecision?.['@_href'])
      .filter(Boolean)
      .map((href: string) => href.replace('#', ''));
    const requiredBKMs = asArray(n.knowledgeRequirement)
      .map((kr: any) => kr.requiredKnowledge?.['@_href'])
      .filter(Boolean)
      .map((href: string) => href.replace('#', ''));

    const decision: DmnDecision = {
      id: n['@_id'],
      name: n['@_name'],
      typeRef: n.variable?.['@_typeRef'],
      requiredInputs,
      requiredDecisions,
      requiredBKMs
    };

    if (n.decisionTable) {
      decision.decisionTable = parseDecisionTable(n.decisionTable);
    } else if (n.literalExpression) {
      decision.literalExpression = { text: textOf(n.literalExpression.text) };
    } else if (n.invocation) {
      // Tres formas en que KIE puede escribir el nombre del BKM:
      // 1. <invocation><text>Nombre</text>...       (nuestro formato)
      // 2. <invocation><literalExpression><text>    (KIE alternativo)
      // 3. Sin nombre inline: se resuelve desde requiredKnowledge href
      const bkmName = textOf(n.invocation.text)
        || textOf(n.invocation.literalExpression?.text)
        || bkmIdToName.get(requiredBKMs[0]) || '';
      const bindings = asArray(n.invocation.binding).map((b: any) => ({
        paramName: b.parameter?.['@_name'] ?? '',
        expressionText: textOf(b.literalExpression?.text)
      }));
      decision.invocation = { bkmName, bindings };
    }

    return decision;
  });

  return {
    id: defs['@_id'],
    name: defs['@_name'],
    namespace: defs['@_namespace'],
    inputData,
    bkms,
    decisions
  };
}

function parseDecisionTable(table: any): DmnDecisionTable {
  const inputs = asArray(table.input).map((inp: any) => ({
    id: inp['@_id'],
    label: inp['@_label'],
    expressionText: textOf(inp.inputExpression?.text),
    typeRef: inp.inputExpression?.['@_typeRef']
  }));

  const outputs = asArray(table.output).map((out: any) => ({
    id: out['@_id'],
    name: out['@_name'],
    label: out['@_label'],
    typeRef: out['@_typeRef']
  }));

  const rules: DmnDecisionTableRule[] = asArray(table.rule).map((r: any) => ({
    id: r['@_id'],
    inputEntries: asArray(r.inputEntry).map((e: any) => textOf(e.text)),
    outputEntries: asArray(r.outputEntry).map((e: any) => textOf(e.text))
  }));

  return {
    hitPolicy: table['@_hitPolicy'] ?? 'UNIQUE',
    inputs,
    outputs,
    rules
  };
}
