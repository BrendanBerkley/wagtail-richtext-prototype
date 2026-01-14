# RichText3: Command-Based Renderer for Wagtail Rich Text

**Date:** 2026-01-14
**Status:** Completed
**Tests:** 18/18 passing

## 1. Problem Definition

The existing `RichText` (v1) implementation fails to correctly render Wagtail/Draft.js ContentState JSON in several edge cases:

- **5/17 tests passing** against the draftjs_exporter test suite
- Nested inline styles render in wrong order
- Adjacent ranges break and merge incorrectly
- Entity + style precedence is inverted (styles wrap entities instead of vice versa)
- Nested lists don't nest properly (siblings instead of children)

### Specific Failures

```
Expected: <p><em>Bold</em><strong>Italic</strong></p>
Received: <p><em>Bold<strong></strong></em>Italic</p>

Expected: <p><a href="/"><em>a</em></a></p>
Received: <p><em><a href="/">a</a></em></p>

Expected: <ul><li>Item<ul><li>Nested</li></ul></li></ul>
Received: <ul><li>Item</li><ul><li>Nested</li></ul></ul>
```

## 2. Investigation

### The Core Problem: Flat → Nested Conversion

ContentState stores ranges as flat offset/length pairs:

```json
{
  "text": "BoldItalic",
  "inlineStyleRanges": [
    {"style": "BOLD", "offset": 0, "length": 10},
    {"style": "ITALIC", "offset": 0, "length": 10}
  ]
}
```

But HTML/React requires a tree:

```html
<strong><em>BoldItalic</em></strong>
```

This flat→nested problem appears in three places:

1. **Overlapping inline styles** - Which wraps which? How to handle partial overlaps?
2. **Entities + styles** - Entities should wrap styles, not vice versa
3. **Nested lists** - Flat blocks with `depth` property must become nested `<ul>/<li>` trees

### v1's Approach (Recursive Range Sorting)

v1 (`components/RichText/index.tsx`) tries to solve this recursively:

1. Sort ranges by offset, then by length (descending), then alphabetically
2. Find overlapping ranges via `pickUntil()`
3. Recursively render nested ranges
4. Track character position with `characterIndex`

**Why it fails:**

- Overlapping range detection only finds ranges starting *within* current range, not *at* the same offset
- Character index tracking gets out of sync with string mutations
- No mechanism to ensure entities wrap styles (alphabetical tiebreaker is arbitrary)
- List nesting uses a separate flawed algorithm

### Python draftjs_exporter's Approach (Command-Based State Machine)

The Python library (github.com/springload/draftjs_exporter) uses a fundamentally different approach:

1. Convert ranges to **commands** at character positions (start/stop pairs)
2. Process text **segment by segment**, applying commands to state machines
3. **StyleState** tracks active styles as a list, wraps nodes when rendering
4. **EntityState** uses a stack + buffer - accumulates nodes while entity is active, wraps all at once when entity closes
5. **WrapperState** manages list nesting via a depth-indexed stack

Key insight: **Build the tree imperatively, then render declaratively.**

## 3. Discarded Alternatives

### Alternative 1: Fix v1's Sorting Algorithm

**Considered:** Adjust the range sorting to handle edge cases better.

**Rejected because:**
- The fundamental architecture is wrong - you can't derive correct nesting from sorting alone
- Partial overlaps require splitting ranges, which the recursive approach doesn't support
- Entity-wraps-style precedence can't be expressed in a sort comparator

### Alternative 2: Use Real DOM APIs

**Considered:** Build actual DOM nodes imperatively, then convert to React.

**Rejected because:**
- Requires browser APIs (`document.createElement`), won't work in SSR/edge runtimes
- Adds unnecessary dependency on DOM environment
- React's `renderToStaticMarkup` in tests wouldn't have access

### Alternative 3: Port draftjs_exporter Exactly

**Considered:** Direct 1:1 port of Python code.

**Rejected because:**
- Python uses a pluggable DOM engine abstraction we don't need
- Some patterns (generators, match statements) need adaptation
- We can simplify since we always output React

## 4. Solution: Two-Pass Command-Based Rendering

### Architecture

```
Pass 1: ContentState → Intermediate Tree (imperative, command-driven)
Pass 2: Intermediate Tree → React Elements (declarative, recursive)
```

### Intermediate Tree Format

```typescript
type Node =
  | { type: 'text'; value: string }
  | { type: 'element'; tag: string | ComponentType; props: object; children: Node[] }
  | { type: 'fragment'; children: Node[] }
```

Plain JS objects - no DOM APIs needed. Works in Node, edge runtimes, workers.

### Files Created (`components/RichText3/`)

| File | Purpose |
|------|---------|
| `types.ts` | ContentState + config type definitions |
| `tree.ts` | Node types, `createElement`, `renderToReact` |
| `command.ts` | Command class, `fromStyleRanges`, `fromEntityRanges`, `buildCommandGroups` |
| `styleState.ts` | Track active styles, wrap nodes |
| `entityState.ts` | Entity stack, node buffering, wrap on completion |
| `wrapperState.ts` | Nested list handling via depth-based stack |
| `compositeDecorators.ts` | Regex pattern matching with overlap prevention |
| `defaults.tsx` | Default block/style/entity/decorator maps |
| `render.ts` | Main orchestration |
| `index.tsx` | Public component API |

### Key Implementation Details

**Command System (`command.ts`):**

```typescript
// Range: { offset: 0, length: 5, style: "BOLD" }
// Becomes:
//   Command("start_inline_style", 0, "BOLD")
//   Command("stop_inline_style", 5, "BOLD")
```

**StyleState (`styleState.ts`):**

```typescript
apply(command) {
  if (command.name === "start_inline_style") this.styles.push(command.data);
  if (command.name === "stop_inline_style") this.styles.splice(indexOf, 1);
}

renderStyles(node) {
  // Sort reverse alphabetically for consistent nesting
  for (const style of this.styles.sort().reverse()) {
    node = createElement(styleElement, {}, node);
  }
  return node;
}
```

**EntityState (`entityState.ts`):**

```typescript
renderEntities(styledNode) {
  if (this.completedEntity !== null) {
    // Entity just closed - wrap all buffered nodes
    return createElement(entityElement, props, this.elementStack);
  }
  if (this.hasEntity()) {
    // Inside entity - buffer the node, don't emit yet
    this.elementStack.push(styledNode);
    return null;
  }
  return styledNode;
}
```

This is how entities wrap styles: styled nodes get buffered while inside an entity, then all wrapped together when the entity closes.

**WrapperState (`wrapperState.ts`):**

- Maintains a stack of wrapper elements indexed by depth
- Returns `null` if block was added to existing wrapper (prevents duplication)
- Handles depth changes by growing or slicing the stack

### Rendering Flow

```typescript
for (const [textSlice, commands] of buildCommandGroups(block)) {
  // 1. Apply commands to state machines
  for (const command of commands) {
    entityState.apply(command);
    styleState?.apply(command);
  }

  // 2. Apply decorators (but not inside entities)
  let node = hasDecorators && entityState.hasNoEntity()
    ? renderDecorators(textSlice)
    : text(textSlice);

  // 3. Wrap with styles
  node = styleState?.renderStyles(node) ?? node;

  // 4. Wrap with entities (or buffer)
  const entityNode = entityState.renderEntities(node);

  // 5. Append if we got a node back
  if (entityNode !== null) appendChild(content, entityNode);
}
```

## 5. Test Results

### Before (v1)

```
Tests: 5 passed, 12 failed, 17 total
```

### After (v3)

```
Tests: 18 passed, 18 total
```

### Test Setup

We created a new test file `RichText3.spec.tsx` using fresh test cases from upstream (`test_cases.json`, 18 tests vs the original 17).

The upstream test data includes a `string_compat` output field with React-compatible entity encoding (`&#x27;` for apostrophes, `&quot;` for quotes). We use this field instead of `string` to match React's serialization.

Two `string_compat` values were updated to match React's output:
- **"Entity with data-*"**: Attribute ordering (React doesn't sort alphabetically)
- **"Big content export"**: Style formatting (`text-decoration:underline` vs `text-decoration: underline;`), img attribute order, trailing space after self-closing tags

### Test Configuration

The test suite requires composite decorators (URL auto-linking, hashtags) matching the Python test config:

```typescript
const testConfig = {
  compositeDecorators: [
    ...COMPOSITE_DECORATORS, // BR decorator
    linkifyDecorator,       // /https?:\/\/[^\s]+/
    hashtagDecorator,       // /#\w+/
  ],
  styleMap: {
    ...STYLE_MAP,
    KBD: "kbd",
    HIGHLIGHT: { element: "strong", props: { style: { textDecoration: "underline" } } },
  },
};
```

These decorators are render-time text transformations - they find patterns via regex and wrap matches in elements. They're configured in the test file, not built into RichText3 defaults.

## 6. Bugs Fixed

| Issue | v1 Behavior | v3 Behavior |
|-------|-------------|-------------|
| Adjacent inline styles | `<em>Bold<strong></strong></em>Italic` | `<em>Bold</em><strong>Italic</strong>` |
| Adjacent entities | `<a>G<a></a></a>F` | `<a>G</a><a>F</a>` |
| Entity + style order | `<em><a>text</a></em>` | `<a><em>text</em></a>` |
| Nested lists | `<ul><li>A</li><ul><li>B</li></ul></ul>` | `<ul><li>A<ul><li>B</li></ul></li></ul>` |
| Newlines in code blocks | `<pre><code>...<br/>...</code></pre>` | `<pre><code>...\n...</code></pre>` |

## 7. Comparison Page

Created `/pages/compare.tsx` for visual side-by-side comparison:

- Full content rendering (v1 vs v3)
- Specific failing test cases with expected HTML shown
- Accessible at `http://localhost:3000/compare`

## 8. Files Changed

### New Files

- `components/RichText3/` - All new implementation (10 files, ~1100 lines)
- `RichText3.spec.tsx` - New test file for v3 with decorator config
- `test_cases.json` - Fresh 18-test suite from upstream (with 2 `string_compat` edits for React)
- `RichText1.spec.tsx` - Test file for v1 (for comparison)
- `RichText2.spec.tsx` - Test file for v2 (for comparison)
- `pages/compare.tsx` - Visual comparison page
- `worklogs/2026-01-14-richtext3-command-based-renderer.md` - This file

### Unchanged

- `components/RichText/` (v1) - Preserved for comparison
- `components/RichText2/` (skeleton) - Preserved (Josh's groundwork)
- `RichText.spec.tsx` - Original test file (points at v2)
- `test_exports.json` - Original 17-test suite

## 9. Usage

```tsx
import RichText from "./components/RichText3";

// Basic usage with defaults
<RichText data={contentState} />

// With custom config
<RichText
  data={contentState}
  config={{
    blockMap: { "custom-block": "section" },
    styleMap: { "CUSTOM": "mark" },
    entityDecorators: { "CUSTOM_ENTITY": CustomComponent },
    compositeDecorators: [
      { strategy: /@\w+/g, component: MentionComponent },
    ],
  }}
/>
```

## 10. Test Summary

| Version | Tests | Passing | Notes |
|---------|-------|---------|-------|
| v1 | 17 | 5 | Original implementation, multiple bugs |
| v2 | 17 | 0 | Unimplemented skeleton |
| v3 | 18 | 18 | New command-based implementation |

## 11. Related Links

- Python draftjs_exporter: https://github.com/springload/draftjs_exporter
- Josh's separate repo: https://github.com/JNaftali/wagtail-richtext-js
- Draft.js ContentState format: https://draftjs.org/docs/api-reference-content-state
