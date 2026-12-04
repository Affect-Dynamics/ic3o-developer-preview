# Repository boundaries

- This repository is the open-source IC3O language/framework, native runtime, API, examples and documentation. It is not the interactive developer workspace.
- The developer workspace (pipelines, graph editor, connections, environments and Collective) lives in `Affect-Dynamics/sc3o-preview`. Make workspace frontend changes there, not in this repository.
- `tools/registry/site/` is the published documentation/registry frontend. `public/docs/book/` is the book. Do not confuse either with the workspace.
- `projects/*/frontend/` and `mode/*/frontend/` are native context-frontend examples or application assets; preserve their regression coverage. `public/ilk.js` and `public/style.css` support those examples.
- Do not restore the retired order allocation or standalone Collective dashboards under `public/`. The framework server root returns JSON service information; its regression test enforces this boundary.
