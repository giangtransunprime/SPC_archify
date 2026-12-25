// Stand-in for archify/renderers/shared/cli.mjs when a command-line renderer runs inside the browser bundle
// (see wrapRenderer in build.mjs). Everything is re-exported unchanged except the three functions that touch
// files: the diagram comes from the current job and the rendered parts go back to it. The checks are the ones
// loadDiagram runs on the command line, minus the file, output-path and repository-evidence steps.
export * from '../../archify/renderers/shared/cli.mjs';
import { validateCrossCollectionContracts } from '../../archify/renderers/shared/cli.mjs';
import { validateSchema } from '../../archify/renderers/shared/validator.mjs';
import { validateEngineeringProfile } from '../../archify/renderers/shared/engineering-profiles.mjs';
import { registerLocale } from '../../archify/renderers/shared/i18n.mjs';
import { prepareDiagramBrandMarks } from '../../archify/renderers/shared/brand-marks.mjs';

let job = null;
export function beginJob(next) { job = next; }

export function loadDiagram({ diagramType }) {
  if (!job) throw new Error('No diagram is being rendered');
  const diagram = job.diagram;
  validateSchema(diagramType, diagram);
  if (diagram.meta?.locale) registerLocale(diagram.meta.locale, diagram.meta.translations);
  validateCrossCollectionContracts(diagramType, diagram);
  validateEngineeringProfile(diagramType, diagram);
  return { diagram, template: '', outPath: '', sourceEvidence: null };
}

// Built-in brand marks resolve without the network; a mark pinned by URL needs a capture the browser cannot make.
export async function loadDiagramWithBrandMarks(options) {
  const loaded = loadDiagram(options);
  await prepareDiagramBrandMarks(options.diagramType, loaded.diagram);
  return loaded;
}

export function writeDiagram(parts) { if (job) job.out = parts; }
