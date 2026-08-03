/**
 * Carga chokko.config.json desde:
 *   1. $CHOKKO_HOME/chokko.config.json  (si la variable de entorno esta definida)
 *   2. {projectRoot}/chokko.config.json  (fallback — config local al proyecto)
 *
 * CHOKKO_HOME puede definirse en .env en la raiz del proyecto
 * (se carga automaticamente, sin dependencias externas).
 *
 * Resolucion de rutas:
 *   dmnDir   / testsDir  -> relativas al directorio del config (CHOKKO_HOME o raiz)
 *   outputDir            -> relativa al proyecto (cwd), porque el JSON compilado
 *                          debe quedar dentro de la estructura del proyecto
 */
const { readFileSync, existsSync } = require('fs');
const { resolve } = require('path');

/** Lee .env e inyecta en process.env las variables no definidas aun. */
function loadDotEnv(projectRoot) {
  const envPath = resolve(projectRoot, '.env');
  if (!existsSync(envPath)) return;
  for (const line of readFileSync(envPath, 'utf-8').split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith('#')) continue;
    const eq = t.indexOf('=');
    if (eq < 1) continue;
    const key = t.slice(0, eq).trim();
    const val = t.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
    if (!(key in process.env)) process.env[key] = val;
  }
}

function loadConfig(projectRoot) {
  loadDotEnv(projectRoot);
  const chokkoHome = process.env.CHOKKO_HOME;

  let configPath;
  let configBase;

  if (chokkoHome) {
    configBase = resolve(chokkoHome);
    configPath = resolve(configBase, 'chokko.config.json');
    if (!existsSync(configPath)) {
      console.error(`CHOKKO_HOME="${chokkoHome}" pero no se encontro chokko.config.json en ese directorio.`);
      process.exit(1);
    }
    console.log(`Config: ${configPath} (CHOKKO_HOME)`);
  } else {
    configBase = projectRoot;
    configPath = resolve(projectRoot, 'chokko.config.json');
    if (!existsSync(configPath)) {
      console.error(
        'No se encontro chokko.config.json.\n' +
        'Opciones:\n' +
        '  - Coloca chokko.config.json en la raiz del proyecto, o\n' +
        '  - Define la variable de entorno CHOKKO_HOME apuntando al directorio que lo contiene.'
      );
      process.exit(1);
    }
  }

  const raw = JSON.parse(readFileSync(configPath, 'utf-8'));

  return {
    dmnDir:    resolve(configBase,   raw.dmnDir    ?? '.'),
    testsDir:  resolve(configBase,   raw.testsDir  ?? 'tests'),
    outputDir: resolve(projectRoot,  raw.outputDir ?? 'packages/api/src/rules'),
  };
}

module.exports = { loadConfig };
