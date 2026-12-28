// Browser entry for the swimlane editor. It bundles the real swimlane renderer and the
// Archify viewer template, so the editor previews exactly what `archify finalize` produces.
import template from '../../archify/assets/template.html';
import { softwareNoticesHtml } from '../../archify/renderers/shared/software-notices.mjs';
import { applyTemplate, renderCards, textUnits } from '../../archify/renderers/shared/utils.mjs';

export { textUnits };
export * as core from './core/index.mjs';
export * as gallery from './core/gallery.mjs';
import { renderSwimlane } from '../../archify/renderers/swimlane/swimlane-core.mjs';
import { renderErd } from '../../archify/renderers/erd/render-erd-core.mjs';
// The nine imports below are command-line scripts; build.mjs wraps each body in `run(process, console)`.
import runArchitecture from '../../archify/renderers/architecture/render-architecture.mjs';
import runWorkflow from '../../archify/renderers/workflow/render-workflow.mjs';
import runSequence from '../../archify/renderers/sequence/render-sequence.mjs';
import runDataflow from '../../archify/renderers/dataflow/render-dataflow.mjs';
import runLifecycle from '../../archify/renderers/lifecycle/render-lifecycle.mjs';
import runClass from '../../archify/renderers/class/render-class.mjs';
import runTree from '../../archify/renderers/tree/render-tree.mjs';
import runTimeline from '../../archify/renderers/timeline/render-timeline.mjs';
import runWaterfall from '../../archify/renderers/waterfall/render-waterfall.mjs';
import { beginJob } from './cli-browser.mjs';
import architectureSchema from '../../archify/schemas/architecture.schema.json';
import workflowSchema from '../../archify/schemas/workflow.schema.json';
import sequenceSchema from '../../archify/schemas/sequence.schema.json';
import dataflowSchema from '../../archify/schemas/dataflow.schema.json';
import lifecycleSchema from '../../archify/schemas/lifecycle.schema.json';
import classSchema from '../../archify/schemas/class.schema.json';
import treeSchema from '../../archify/schemas/tree.schema.json';
import timelineSchema from '../../archify/schemas/timeline.schema.json';
import waterfallSchema from '../../archify/schemas/waterfall.schema.json';
import commonSchema from '../../archify/schemas/common.schema.json';

const page = template.replace('</head>', `${softwareNoticesHtml}\n</head>`);

export function buildPage(diagram) {
  const { svg, report } = renderSwimlane(diagram);
  const meta = diagram.meta || {};
  const html = applyTemplate(page, {
    title: meta.title,
    subtitle: meta.subtitle,
    svg,
    cards: renderCards(diagram.cards),
    locale: meta.locale,
    visualPreset: meta.visual_preset || 'classic',
    sourceEvidence: null,
  });
  return { html, svg, report };
}

// Same page archify produces for an `erd` diagram; report holds the table, row and route boxes.
export function buildErdPage(diagram) {
  const { svg, report } = renderErd(diagram);
  const meta = diagram.meta || {};
  const html = applyTemplate(page, {
    title: meta.title,
    subtitle: meta.subtitle,
    svg,
    cards: renderCards(diagram.cards),
    locale: meta.locale,
    visualPreset: meta.visual_preset || 'classic',
    sourceEvidence: null,
  });
  return { html, svg, report };
}

export function diagnosticsOf(error) {
  const list = error?.archifyDiagnostics || error?.diagnostics;
  if (Array.isArray(list) && list.length) return list.map((d) => d.message || String(d));
  return [String(error?.message || error)];
}

// ---- the other archify diagram types -------------------------------------------------------------
const RUNNERS = {
  architecture: runArchitecture, workflow: runWorkflow, sequence: runSequence, dataflow: runDataflow, lifecycle: runLifecycle,
  class: runClass, tree: runTree, timeline: runTimeline, waterfall: runWaterfall,
};
export const diagramTypes = Object.keys(RUNNERS);
// JSON Schemas of those types (and the shared definitions), for editors that build forms from them.
export const schemas = {
  architecture: architectureSchema, workflow: workflowSchema, sequence: sequenceSchema, dataflow: dataflowSchema, lifecycle: lifecycleSchema,
  class: classSchema, tree: treeSchema, timeline: timelineSchema, waterfall: waterfallSchema, common: commonSchema,
};

class RendererExit extends Error {}
let renderQueue = Promise.resolve();

// Draws one of the types above exactly as its command-line renderer does and returns the page archify would
// write (without the delivery gates of `archify finalize`) plus the bare svg. Renders run one at a time because
// the scripts share one input slot. With { report: true } the script runs a second time in --layout-json mode
// and its layout report is returned too (null for types that have none).
// The page folds a tree with its own script; the bare svg has none, so the branches marked "collapsed" are folded here.
function foldTree(svg, nodes) {
  const shut = new Set((nodes || []).filter((n) => n.collapsed && nodes.some((k) => k.parent === n.id)).map((n) => n.id));
  if (!shut.size) return svg;
  return svg.replace(/<(?:g|path)\b[^>]*>/g, (tag) => {
    const above = /data-tree-ancestors="([^"]*)"/.exec(tag), toggle = /data-tree-toggle="([^"]*)"/.exec(tag), node = /data-node-id="([^"]*)"/.exec(tag);
    let more = above && above[1].split(' ').some((id) => shut.has(id)) ? ' data-tree-hidden=""' : '';
    if (toggle && shut.has(toggle[1])) tag = tag.replace('aria-expanded="true"', 'aria-expanded="false"');
    if (node && shut.has(node[1])) more += ' data-tree-collapsed=""';
    return more ? tag.replace(/\/?>$/, (end) => more + end) : tag;
  });
}

export function buildDiagramPage(type, diagram, { report = false } = {}) {
  const next = renderQueue.then(async () => {
    const run = RUNNERS[type];
    if (!run) throw new Error(`Unknown diagram type: ${type}`);
    const once = async (flags) => {
      const job = { diagram: JSON.parse(JSON.stringify(diagram)), out: null };
      const printed = [];
      const proc = {
        argv: ['node', `render-${type}.mjs`, ...flags], env: {}, exitCode: 0, platform: 'browser', cwd: () => '/',
        exit() { throw new RendererExit(); },
        stdout: { write: (text) => { printed.push(String(text)); return true; } }, stderr: { write: () => true },
      };
      const quiet = { log: (text) => { printed.push(String(text)); }, warn() {}, error() {}, info() {}, debug() {} };
      beginJob(job);
      try { await run(proc, quiet); } catch (error) { if (!(error instanceof RendererExit)) throw error; } finally { beginJob(null); }
      return { job, printed };
    };
    const { job } = await once([]);
    if (!job.out) throw new Error('The renderer produced no page');
    const { svg, cards } = job.out, meta = job.out.meta || {};
    const html = applyTemplate(page, {
      title: meta.title,
      subtitle: meta.subtitle,
      svg,
      cards: renderCards(cards),
      locale: meta.locale,
      visualPreset: meta.visual_preset || 'classic',
      sourceEvidence: null,
    });
    let layout = null;
    if (report) {
      const { printed } = await once(['--layout-json']);
      try { layout = JSON.parse(printed[printed.length - 1]); } catch { layout = null; }
    }
    return { html, svg: type === 'tree' ? foldTree(svg, diagram.nodes) : svg, report: layout };
  });
  renderQueue = next.catch(() => {});
  return next;
}
