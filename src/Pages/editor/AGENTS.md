# Editor area

## Overview

The visual editor is split between `src/Pages/EditorPage.tsx` and this folder. `EditorPage` owns page data, selection, the top level actions, history dispatch, and auto save. The files here own the panels, tree rules, history reducer, style patches, HTML rendering, frame syncing, and media helpers.

## Key files

| File | Owns |
|---|---|
| `history.ts` | One undo stack per page, with a 600 millisecond sliding merge when `mergeKey` is set |
| `tree.ts` | Component lookup, move, insert, duplicate, and paste rules, including link conflicts |
| `stylePatch.ts` | Style changes for one device at a time, layer comparison, and inline style handling |
| `canvasFrame.ts` | Script free frame HTML, DOM syncing, and the open canvas edit hook |
| `renderHtml.ts` | Editor components to page HTML |
| `mediaUtils.ts` | Upload limits, file icons, error text, and media usage counts |
| `constants.tsx`, `elementEditors.tsx`, `fields.tsx`, `styleSections.ts` | Shared labels, default props, field controls, and style controls |

## Conventions

- One undo history stack exists per page. A repeated edit to the same element within 600 milliseconds replaces the top step when the caller supplies the same `mergeKey`.
- Every move, insert, duplicate, and paste goes through `tree.ts`. A new parent must be a container. Reordering inside the current parent is allowed.
- A link must never end up inside a linked element. A move that would nest links is refused with `LINK_REFUSAL`.
- List items stay in lists, table parts keep their parent tag, and strict parents take nothing else.
- Style edits store only the current device delta. A value that matches the layer below drops the override. An edited property stays in the inline `style` attribute so it wins.
- Frame syncing removes `script` tags and inline `on` handlers before the frame sees the HTML. Keep that behavior for every frame path except deliberate source view.
- Typing on the canvas opens an edit session. Editor actions call `finishCanvasEdit` before they save, so the in progress text becomes its own undo step.
- Images allow `jpeg`, `png`, `webp`, and `gif` up to 5 MB. Other files use the fixed extension list up to 20 MB. The browser checks name and size, and the server checks bytes.

## Gotchas

- Auto save runs three seconds after the last change. A failed save waits for Retry.
- `cloneWithNewIds` gives new ids to the component tree and nav items, strips anchors, and adds " (Copy)" only to the top name.
- `dropScripts` removes script tags and inline handlers. Without it the frame console fills with blocked script errors.
- Media usage counts sources, backgrounds, gallery images, file links, the body background, and the favicon. A delete dialog that misses one of these leaves a broken reference.
- `siteStyles.ts` is a hand kept copy in both repos. The roundtrip script fails when the shared block differs byte for byte.

## Related specs

- 0002 link rules
- 0003 style layers
- 0005 editor tree and history
- 0006 media picker
- 0009 file uploads
- 0013 generic import and frame syncing
- 0015 direct canvas editing
- 0017 drag and resize on canvas

_Drafted by /audit from the repo, worth a quick human pass. Edit freely: once a line stops matching this draft, later runs treat it as curated and will flag rather than overwrite it._
