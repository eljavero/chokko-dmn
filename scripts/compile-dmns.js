/**
 * Compila *.dmn encontrados en dmnDir (segun chokko.config.json).
 * Si se pasa un nombre de regla como argumento, compila solo ese archivo.
 *
 * Uso:
 *   node compile-dmns.js              # compila todos
 *   node compile-dmns.js discount-rule # compila solo discount-rule.dmn
 */
const { execSync } = require('child_process');
const { readdirSync, existsSync } = require('fs');
const { resolve, basename } = require('path');
const { loadConfig } = require('./load-config');

// __dirname es siempre el directorio scripts/ del proyecto, sin importar
// desde donde se invoque el script. process.cwd() falla cuando se llama
// desde fuera del proyecto (CHOKKO_HOME en otro directorio).
const projectRoot = require('path').resolve(__dirname, '..');
const ruleArg  = process.argv[2];           // nombre de regla opcional
const { dmnDir, outputDir } = loadConfig(projectRoot);

let dmns;
if (ruleArg) {
  const specific = resolve(dmnDir, `${ruleArg}.dmn`);
  if (!existsSync(specific)) {
    console.error(`No se encontro: ${specific}`);
    process.exit(1);
  }
  dmns = [`${ruleArg}.dmn`];
} else {
  dmns = readdirSync(dmnDir).filter(f => f.endsWith('.dmn'));
  if (dmns.length === 0) {
    console.error(`No se encontraron archivos .dmn en: ${dmnDir}`);
    process.exit(1);
  }
}

for (const dmn of dmns) {
  const name   = basename(dmn, '.dmn');
  const input  = resolve(dmnDir, dmn);
  const output = resolve(outputDir, `${name}.json`);
  console.log(`Compilando ${dmn} -> ${output}`);
  execSync(
    `node "${require('path').join(projectRoot, 'packages/dmn-compiler/dist/cli.js')}" "${input}" -o "${output}"`,
    { stdio: 'inherit' }
  );
}
