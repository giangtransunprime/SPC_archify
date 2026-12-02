# Vertical Swimlane Renderer

Render `diagram_type: "swimlane"` JSON files into the standard Archify HTML template.
Use it for business and operating procedures: one vertical lane per role, steps
numbered from top to bottom, decision diamonds, and a description column beside
each row.

```bash
node archify/renderers/swimlane/render-swimlane.mjs input.swimlane.json output.html
```

`--layout-json` prints lane, row, step and route geometry instead of HTML.

## Input

```json
{
  "schema_version": 1,
  "diagram_type": "swimlane",
  "meta": { "title": "Order fulfilment", "output": "order.html" },
  "lanes": [{ "id": "sales", "label": "Sales" }, { "id": "wh", "label": "Warehouse" }],
  "steps": [
    { "id": "check", "lane": "sales", "shape": "decision", "label": "1. In stock?", "description": "Sales checks stock." },
    { "id": "ship", "lane": "wh", "label": "2. Ship", "description": "Pick, pack and ship.", "system": "Delivery note" }
  ],
  "edges": [{ "from": "check", "to": "ship", "label": "yes" }]
}
```

Steps take the row below the previous step unless `row` is set. A step has a
`type` (the same component tones as other modes; decisions default to
`security`), optional `tag`, `description`, `system` and `number` (read from a
leading `1.` in the label when omitted). A lane with `variant: "exception"` is
drawn with a dashed border for returns and failure paths.

`layout.laneWidth`, `layout.descriptionWidth` and `layout.descriptionTitle` tune
the columns.

`shape` takes `step` (rounded box), `decision` (diamond), `terminator` (oval, for a
first or last step) and `subprocess` (a box with a bar on each side, for a step that
is itself a process).

`tables` on a step lists the ids of the database tables it reads or writes (the
entities of an `erd` diagram). The renderer adds a muted `DB: a, b` line under the
description, keeps the ids as `data-swimlane-tables`, and reports them in
`--layout-json`. The ids live in another file, so they are not checked here; the
visual editor checks them and builds a page that shows both diagrams side by side.

`layout.columns` adds up to two columns after the description, each with an `id`, a
`title` and a `width` (default 120). A step fills its cell with
`cells: { "<column id>": "text" }`; cells of one column and row stack, and a row
grows to hold them. A column's `spans` (`{ "from": "<step id>", "to": "<step id>",
"text": "…" }`) draw one tall cell across every row from one step to another, for a
fact that belongs to several steps. A span replaces the cells of the steps it covers,
so a step cell inside a span, two overlapping spans, an unknown column or step, and
a span that runs upward are reported instead of drawn. With no `layout.columns` the
output is unchanged. See `examples/training-process.swimlane.json`.

## Routing

Edges try orthogonal routes from simplest to most detoured: straight, side-first,
down-first, then detours or outer gutters. The first route that crosses no step
wins. `route` (`side-first`, `down-first`), `fromSide` and `toSide` narrow the
choices. Edge labels are placed on a segment clear of steps, other labels and
other routes.

| Code | Refused input |
| --- | --- |
| `swimlane/duplicate-id` / `swimlane/duplicate-lane` | an id declared twice |
| `swimlane/unknown-lane` / `swimlane/unknown-step` | a lane or step that is not declared |
| `swimlane/cell-conflict` | two steps in the same lane and row |
| `swimlane/self-edge` | an edge from a step to itself |
| `swimlane/route-blocked` | no route avoids crossing a step |
| `swimlane/route-unsupported` | `route`, `fromSide` or `toSide` that no candidate route offers |

## Visual editor

`tools/swimlane-editor/` (outside the skill package) holds an offline browser editor for this JSON.
It bundles this renderer and the Archify viewer template, so the preview is the real Archify page
(`renderSwimlane` in `swimlane-core.mjs` is shared by the CLI and the editor). See its README.


## Steps across several lanes

A step may carry `span` (an integer, default 1): it starts in its own `lane` and stretches over that many lanes to the right, for a step several departments carry out together. The box is centred across the lanes, the cells it covers count as taken (another step in them is a `swimlane/cell-conflict`), and a span that runs past the last lane is cut to fit.
