#!/usr/bin/env node
/**
 * Compila el DMN correspondiente al payload y evalua.
 * Convencion de nombre:
 *   {testsDir}/{rule-name}-payload.yaml  ->  {dmnDir}/{rule-name}.dmn  ->  {outputDir}/{rule-name}.json
 *
 * La ubicacion del config se determina por:
 *   $CHOKKO_HOME/chokko.config.json   (si CHOKKO_HOME esta definido)
 *   {projectRoot}/chokko.config.json  (fallback)
 *
 * Uso:
 *   npm run eval                    # auto-descubre *-payload.yaml en testsDir
 *   npm run eval -- discount-rule   # especifica la regla por nombre
 */
const { execSync } = require('child_process');
const { readdirSync, readFileSync } = require('fs');
const { resolve, basename } = require('path');
const { loadConfig } = require('./load-config');

// __dirname ancla al directorio scripts/ del proyecto independientemente
// del cwd desde donde se invoque el script.
const projectRoot = require('path').resolve(__dirname, '..');
const { dmnDir, testsDir, outputDir } = loadConfig(projectRoot);
const ruleArg = process.argv[2];

// 1. Determinar la regla a evaluar
let ruleName;
if (ruleArg) {
  ruleName = ruleArg;
} else {
  const payloads = readdirSync(testsDir).filter(f => f.endsWith('-payload.yaml') || f.endsWith('-payload.yml'));
  if (payloads.length === 0) {
    console.error(`No se encontraron archivos *-payload.yaml en: ${testsDir}`);
    process.exit(1);
  }
  if (payloads.length > 1) {
    console.log(`Multiples payloads: ${payloads.join(', ')}`);
    console.log(`Usando el primero. Para especificar: npm run eval -- <rule-name>\n`);
  }
  ruleName = basename(payloads[0]).replace(/-payload\.(yaml|yml)$/, '');
}

const yamlPath  = resolve(testsDir,  `${ruleName}-payload.yaml`);
const dmnPath   = resolve(dmnDir,    `${ruleName}.dmn`);
const rulesPath = resolve(outputDir, `${ruleName}.json`);

// 2. Compilar solo ese DMN
console.log(`Compilando ${dmnPath} -> ${rulesPath}`);
execSync(
  `node "${resolve(__dirname, '../packages/dmn-compiler/dist/cli.js')}" "${dmnPath}" -o "${rulesPath}"`,
  { stdio: 'inherit' }
);

// 3. Parsear el payload YAML (formato: decision: + input: block, sin campo model)
function parseValue(raw) {
  const t = raw.trim();
  if (t === 'true')  return true;
  if (t === 'false') return false;
  if (t === 'null' || t === '~') return null;
  const n = Number(t);
  if (t !== '' && !isNaN(n)) return n;
  if ((t.startsWith('"') && t.endsWith('"')) || (t.startsWith("'") && t.endsWith("'"))) return t.slice(1, -1);
  return t;
}

function parsePayload(text) {
  const result = { input: {} };
  let inInput = false;
  for (const line of text.split(/\r?\n/)) {
    if (line.trim() === '' || line.trim().startsWith('#')) continue;
    if (!inInput) {
      if (line.trimEnd() === 'input:') { inInput = true; continue; }
      const sep = line.indexOf(':');
      if (sep > 0) result[line.slice(0, sep).trim()] = parseValue(line.slice(sep + 1));
    } else {
      if (/^\S/.test(line)) {
        inInput = false;
        const sep = line.indexOf(':');
        if (sep > 0) result[line.slice(0, sep).trim()] = parseValue(line.slice(sep + 1));
      } else {
        const sep = line.indexOf(':');
        if (sep > 0) result.input[line.slice(0, sep).trim()] = parseValue(line.slice(sep + 1));
      }
    }
  }
  return result;
}

const payload = parsePayload(readFileSync(yamlPath, 'utf-8'));

// 4. Evaluar con el motor
const { RulesEngine, DecisionEvaluationError } = require(resolve(projectRoot, 'packages/rules-runtime/dist/engine.js'));
const rules = JSON.parse(readFileSync(rulesPath, 'utf-8'));
const engine = new RulesEngine(rules);

try {
  console.log(`\nEvaluando decision: ${payload.decision || '(todas)'}`);
  const result = engine.evaluate(payload.input, payload.decision);
  console.log(JSON.stringify(result, null, 2));
} catch (err) {
  const { DecisionEvaluationError: DEE } = require(resolve(projectRoot, 'packages/rules-runtime/dist/engine.js'));
  if (err instanceof DEE) {
    console.error(`DecisionEvaluationError: ${err.message}`);
    process.exit(1);
  }
  throw err;
}
