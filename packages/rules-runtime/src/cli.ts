#!/usr/bin/env node
/**
 * CLI para probar el motor de reglas desde un archivo YAML.
 *
 * Convencion de nombre: el campo `model` del YAML resuelve al archivo
 *   packages/api/src/rules/{model}-rules.json
 *
 * Uso:
 *   node packages/rules-runtime/dist/cli.js tests/discount-gold.yaml
 *
 * Formato del YAML:
 *   model: example          # -> packages/api/src/rules/example-rules.json
 *   decision: Discount      # opcional: si se omite evalua todas las decisiones
 *   input:
 *     Customer Status: Gold
 *     Order Size: 650
 */
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { RulesEngine, DecisionEvaluationError } from './engine';

interface TestCase {
  model: string;
  decision?: string;
  input: Record<string, string | number | boolean | null>;
}

function parseValue(raw: string): string | number | boolean | null {
  const t = raw.trim();
  if (t === 'true')  return true;
  if (t === 'false') return false;
  if (t === 'null' || t === '~') return null;
  const n = Number(t);
  if (t !== '' && !isNaN(n)) return n;
  if ((t.startsWith('"') && t.endsWith('"')) ||
      (t.startsWith("'") && t.endsWith("'"))) return t.slice(1, -1);
  return t;
}

function parseYaml(text: string): TestCase {
  const lines = text.split(/\r?\n/);
  const result: any = { input: {} };
  let inInput = false;

  for (const line of lines) {
    if (line.trim() === '' || line.trim().startsWith('#')) continue;

    if (!inInput) {
      if (line.trimEnd() === 'input:') { inInput = true; continue; }
      const sep = line.indexOf(':');
      if (sep > 0) {
        result[line.slice(0, sep).trim()] = parseValue(line.slice(sep + 1));
      }
    } else {
      if (/^\S/.test(line)) {           // vuelve al nivel raiz
        inInput = false;
        const sep = line.indexOf(':');
        if (sep > 0) result[line.slice(0, sep).trim()] = parseValue(line.slice(sep + 1));
      } else {
        const sep = line.indexOf(':');
        if (sep > 0) result.input[line.slice(0, sep).trim()] = parseValue(line.slice(sep + 1));
      }
    }
  }

  if (!result.model) {
    throw new Error('El YAML debe incluir el campo "model" con el nombre del modelo DMN compilado.');
  }
  return result as TestCase;
}

function main(): void {
  const yamlPath = process.argv[2];

  if (!yamlPath) {
    console.error('Uso: dmn-eval <archivo.yaml>\n');
    console.error('Formato YAML:');
    console.error('  model: example          # -> packages/api/src/rules/example-rules.json');
    console.error('  decision: Discount      # opcional');
    console.error('  input:');
    console.error('    Customer Status: Gold');
    console.error('    Order Size: 650');
    process.exit(1);
  }

  let testCase: TestCase;
  try {
    testCase = parseYaml(readFileSync(resolve(process.cwd(), yamlPath), 'utf-8'));
  } catch (err) {
    console.error(`Error leyendo YAML: ${(err as Error).message}`);
    process.exit(1);
  }

  const rulesPath = resolve(
    process.cwd(),
    `packages/api/src/rules/${testCase.model}.json`
  );

  let rules: any;
  try {
    rules = JSON.parse(readFileSync(rulesPath, 'utf-8'));
  } catch {
    console.error(`No se encontro el archivo de reglas: ${rulesPath}`);
    process.exit(1);
  }

  const engine = new RulesEngine(rules);

  try {
    const result = engine.evaluate(testCase.input, testCase.decision);
    console.log(JSON.stringify(result, null, 2));
  } catch (err) {
    if (err instanceof DecisionEvaluationError) {
      console.error(`DecisionEvaluationError: ${(err as Error).message}`);
      process.exit(1);
    }
    throw err;
  }
}

main();
