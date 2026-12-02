import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadDiagram, writeDiagram } from '../shared/cli.mjs';
import { renderErd } from './render-erd-core.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const layoutJsonMode = process.argv.includes('--layout-json');
const cliArgs = process.argv.filter((arg) => arg !== '--layout-json');
const { diagram: er, template, outPath, sourceEvidence } = loadDiagram({
  rendererDir: __dirname,
  diagramType: 'erd',
  defaultExample: 'orders.erd.json',
  argv: cliArgs,
});
const { svg, report } = renderErd(er, { layoutOnly: layoutJsonMode });

if (layoutJsonMode) {
  console.log(JSON.stringify(report, null, 2));
  process.exit(0);
}
writeDiagram({
  outPath,
  template,
  diagramType: 'erd',
  meta: er.meta,
  svg,
  cards: er.cards,
  sourceEvidence,
});
