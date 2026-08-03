import * as fs from 'fs';
import * as path from 'path';
import type { APIGatewayProxyEventV2, APIGatewayProxyResultV2 } from 'aws-lambda';
import { RulesEngine, DecisionEvaluationError } from '@chokko-dmn/rules-runtime';
import type { CompiledRules } from '@chokko-dmn/dmn-compiler';
import { generatePortalHtml } from '../portal/generatePortal';

// ---------------------------------------------------------------------------
// Registro de modelos: carga todos los *.json de rules/ al arrancar
// ---------------------------------------------------------------------------
interface ModelEntry {
  rules: CompiledRules;
  engine: RulesEngine;
}

function loadModels(): Map<string, ModelEntry> {
  const registry = new Map<string, ModelEntry>();
  // __dirname = dist/src/lambda  →  ../../.. = raiz del paquete api  →  src/rules
  // En Lambda el bundle copia los JSON al mismo directorio, se puede
  // sobreescribir con la variable de entorno RULES_DIR.
  const rulesDir = process.env.RULES_DIR
    ?? path.join(__dirname, '..', '..', '..', 'src', 'rules');
  if (!fs.existsSync(rulesDir)) return registry;

  for (const file of fs.readdirSync(rulesDir)) {
    if (!file.endsWith('.json')) continue;
    try {
      const rules: CompiledRules = JSON.parse(
        fs.readFileSync(path.join(rulesDir, file), 'utf-8')
      );
      registry.set(rules.name, { rules, engine: new RulesEngine(rules) });
    } catch {
      // modelo invalido — se omite
    }
  }
  return registry;
}

const registry = loadModels();
const allRules = [...registry.values()].map(e => e.rules);
const portalHtml = generatePortalHtml(allRules);

// ---------------------------------------------------------------------------
// Rutas
//   GET  /                                          -> portal HTML
//   GET  /portal                                    -> portal HTML
//   GET  /models                                    -> lista JSON de modelos
//   POST /models/{modelo}/decisions/{decision}      -> evalua decision
//   POST /decisions/{decision}                      -> busca en todos los modelos (compat)
// ---------------------------------------------------------------------------
const MODEL_DECISION_ROUTE = /^\/models\/([^/]+)\/decisions\/([^/]+)$/;
const DECISION_ROUTE       = /^\/decisions\/([^/]+)$/;

export async function handler(event: APIGatewayProxyEventV2): Promise<APIGatewayProxyResultV2> {
  const method = event.requestContext?.http?.method ?? 'GET';
  const rawPath = event.rawPath ?? '/';

  // Portal HTML
  if (method === 'GET' && (rawPath === '/' || rawPath === '/portal')) {
    return html(portalHtml);
  }

  // Lista de modelos
  if (method === 'GET' && rawPath === '/models') {
    const list = [...registry.values()].map(e => ({
      name: e.rules.name,
      namespace: e.rules.namespace,
      inputs: e.rules.inputs.map(i => i.name),
      decisions: e.rules.evaluationOrder
    }));
    return json(200, list);
  }

  // POST /models/{modelo}/decisions/{decision}
  const modelDecisionMatch = MODEL_DECISION_ROUTE.exec(rawPath);
  if (method === 'POST' && modelDecisionMatch) {
    const modelName   = decodeURIComponent(modelDecisionMatch[1]);
    const decisionName = decodeURIComponent(modelDecisionMatch[2]);
    return evalDecision(event, modelName, decisionName);
  }

  // POST /decisions/{decision}  — compatibilidad: busca en todos los modelos
  const decisionMatch = DECISION_ROUTE.exec(rawPath);
  if (method === 'POST' && decisionMatch) {
    const decisionName = decodeURIComponent(decisionMatch[1]);
    for (const [modelName] of registry) {
      const entry = registry.get(modelName)!;
      if (entry.rules.decisions.some(d => d.name === decisionName)) {
        return evalDecision(event, modelName, decisionName);
      }
    }
    return json(404, { error: `Decision no encontrada en ningun modelo: "${decisionName}"` });
  }

  return json(404, { error: `Ruta no encontrada: ${method} ${rawPath}` });
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
async function evalDecision(
  event: APIGatewayProxyEventV2,
  modelName: string,
  decisionName: string
): Promise<APIGatewayProxyResultV2> {
  const entry = registry.get(modelName);
  if (!entry) return json(404, { error: `Modelo no encontrado: "${modelName}"` });

  try {
    const body = event.body ? JSON.parse(event.body) : {};
    const result = entry.engine.evaluate(body, decisionName);
    return json(200, result);
  } catch (err) {
    const isClientError = err instanceof DecisionEvaluationError;
    return json(isClientError ? 400 : 500, { error: (err as Error).message });
  }
}

function json(statusCode: number, data: unknown): APIGatewayProxyResultV2 {
  return {
    statusCode,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data, null, 2)
  };
}

function html(body: string): APIGatewayProxyResultV2 {
  return {
    statusCode: 200,
    headers: { 'Content-Type': 'text/html; charset=utf-8' },
    body
  };
}

