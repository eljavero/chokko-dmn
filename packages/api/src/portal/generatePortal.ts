import type { CompiledRules, CompiledDecision, CompiledDecisionTable } from '@chokko-dmn/dmn-compiler';
import { stringifyExpr, stringifyUnaryTests } from '@chokko-dmn/feel-core';

/**
 * Genera una pagina HTML de documentacion ("API portal") a partir de uno o
 * varios modelos compilados. Lista inputs, decisiones y ejemplos curl.
 */
export function generatePortalHtml(rules: CompiledRules | CompiledRules[]): string {
  const models = Array.isArray(rules) ? rules : [rules];

  const modelCards = models.map(m => {
    const decisionLinks = m.decisions
      .map(d => `<li><a href="#${escapeHtml(slug(m.name))}-${escapeHtml(slug(d.name))}">${escapeHtml(d.name)}</a></li>`)
      .join('\n');

    const inputsRows = m.inputs
      .map(i => `<tr><td>${escapeHtml(i.name)}</td><td>${escapeHtml(i.typeRef)}</td></tr>`)
      .join('\n');

    const decisionsHtml = m.decisions
      .map(d => renderDecision(d, m.name))
      .join('\n');

    return `
    <article class="model" id="model-${escapeHtml(slug(m.name))}">
      <h2>${escapeHtml(m.name)}</h2>
      <p class="namespace"><code>${escapeHtml(m.namespace)}</code></p>
      <details open>
        <summary><strong>Inputs del modelo</strong></summary>
        <table>
          <thead><tr><th>Nombre</th><th>Tipo</th></tr></thead>
          <tbody>${inputsRows}</tbody>
        </table>
      </details>
      <details open>
        <summary><strong>Decisiones</strong></summary>
        <nav><ul>${decisionLinks}</ul></nav>
        ${decisionsHtml}
      </details>
    </article>`;
  }).join('\n<hr />\n');

  const modelNav = models
    .map(m => `<li><a href="#model-${escapeHtml(slug(m.name))}">${escapeHtml(m.name)}</a></li>`)
    .join('\n');

  return `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>Chokko DMN API Portal</title>
<style>
  :root { color-scheme: light dark; }
  body { font-family: -apple-system, Segoe UI, Roboto, sans-serif; max-width: 960px; margin: 2rem auto; padding: 0 1rem; line-height: 1.5; }
  h1 { margin-bottom: 0.25rem; }
  .namespace { color: #777; font-size: 0.9rem; margin-top: 0; }
  table { border-collapse: collapse; width: 100%; margin: 1rem 0; }
  th, td { border: 1px solid #ccc; padding: 0.4rem 0.6rem; text-align: left; font-size: 0.9rem; }
  th { background: rgba(127,127,127,0.15); }
  .rule-id { color: #888; font-size: 0.8rem; white-space: nowrap; }
  section.decision { border-top: 2px solid rgba(127,127,127,0.25); padding-top: 1.5rem; margin-top: 2rem; }
  pre { background: #1e1e1e; color: #d4d4d4; padding: 0.75rem 1rem; border-radius: 6px; overflow-x: auto; font-size: 0.85rem; }
  nav ul { padding-left: 1.2rem; }
  .badge { display: inline-block; background: #2563eb; color: #fff; border-radius: 4px; padding: 0.1rem 0.5rem; font-size: 0.75rem; font-weight: bold; margin-right: 0.4rem; }
  .badge.get { background: #16a34a; }
  details { margin: 1rem 0; }
  summary { cursor: pointer; font-size: 1rem; padding: 0.25rem 0; }
  article.model { margin-bottom: 2rem; }
  footer { margin-top: 3rem; color: #888; font-size: 0.8rem; }
</style>
</head>
<body>
  <h1>Chokko DMN API Portal</h1>
  <p><span class="badge">POST</span><code>/models/{modelo}/decisions/{decision}</code></p>
  <p><span class="badge">GET</span><code>/models</code> — lista de modelos disponibles</p>

  <h2>Modelos</h2>
  <nav><ul>${modelNav}</ul></nav>

  ${modelCards}

  <footer>Generado automaticamente por Chokko DMN.</footer>
</body>
</html>`;
}


function renderDecision(decision: CompiledDecision, modelName: string): string {
  const requires = decision.requires.length
    ? `<p><strong>Requiere:</strong> ${decision.requires.map(escapeHtml).join(', ')}</p>`
    : '';

  const isTable = decision.logic.type === 'decisionTable';
  const isInvocation = decision.logic.type === 'invocation';
  let logicHtml: string;
  if (isTable) {
    logicHtml = renderDecisionTable(decision.logic as CompiledDecisionTable);
  } else if (isInvocation) {
    const inv = decision.logic as any;
    logicHtml = `<p><strong>Invoca BKM:</strong> <code>${escapeHtml(inv.bkmName)}</code></p>`;
  } else {
    logicHtml = `<pre>${escapeHtml(stringifyExpr((decision.logic as any).expression))}</pre>`;
  }

  const exampleInputs = isTable
    ? Object.fromEntries((decision.logic as CompiledDecisionTable).inputs.map(i => [i.name, '...']))
    : {};

  const exampleBody = JSON.stringify(exampleInputs, null, 2);
  const modelSlug = encodeURIComponent(modelName);
  const decisionSlug = encodeURIComponent(decision.name);

  return `
    <section class="decision" id="${escapeHtml(slug(modelName))}-${escapeHtml(slug(decision.name))}">
      <h3>${escapeHtml(decision.name)}</h3>
      ${requires}
      ${logicHtml}
      <pre>curl -X POST http://localhost:3000/models/${modelSlug}/decisions/${decisionSlug} \\
  -H "Content-Type: application/json" \\
  -d '${exampleBody}'</pre>
    </section>
  `;
}

function renderDecisionTable(table: CompiledDecisionTable): string {
  const inputHeaders = table.inputs.map(i => `<th>${escapeHtml(i.name)}</th>`).join('');
  const outputHeaders = table.outputs.map(o => `<th>${escapeHtml(o.name)}</th>`).join('');

  const rows = table.rules
    .map(rule => {
      const inputCells = rule.conditions
        .map(c => `<td>${escapeHtml(stringifyUnaryTests(c) || '-')}</td>`)
        .join('');
      const outputCells = table.outputs
        .map(o => `<td>${escapeHtml(stringifyExpr(rule.outputs[o.name]))}</td>`)
        .join('');
      return `<tr><td class="rule-id">${escapeHtml(rule.id)}</td>${inputCells}${outputCells}</tr>`;
    })
    .join('\n');

  return `
    <table>
      <thead><tr><th>#</th>${inputHeaders}${outputHeaders}</tr></thead>
      <tbody>${rows}</tbody>
    </table>
    <p><strong>Hit policy:</strong> ${escapeHtml(table.hitPolicy)}</p>
  `;
}

function slug(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, '-');
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
