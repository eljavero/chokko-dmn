#!/usr/bin/env node
import { readFileSync, writeFileSync } from 'fs';
import { parseDmn } from '@chokko-dmn/dmn-parser';
import { compile } from './compile';

function main(): void {
  const args = process.argv.slice(2);
  const inputPath = args[0];
  const outIndex = args.indexOf('-o');
  const outputPath = outIndex >= 0 ? args[outIndex + 1] : undefined;

  if (!inputPath) {
    console.error('Uso: dmn-compile <archivo.dmn> -o <salida.json>');
    process.exit(1);
  }

  const xml = readFileSync(inputPath, 'utf-8');
  const model = parseDmn(xml);
  const compiled = compile(model);
  const json = JSON.stringify(compiled, null, 2);

  if (outputPath) {
    writeFileSync(outputPath, json, 'utf-8');
    console.log(`Reglas compiladas escritas en ${outputPath}`);
  } else {
    console.log(json);
  }
}

main();
