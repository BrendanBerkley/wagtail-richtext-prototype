import { ReactElement } from "react";
import { renderToReact, resetKeyCounter } from "./tree";
import { render, RenderConfig } from "./render";
import { ContentState, Config } from "./types";
import {
  BLOCK_MAP,
  STYLE_MAP,
  ENTITY_DECORATORS,
  COMPOSITE_DECORATORS,
} from "./defaults";

export interface RichTextProps {
  data: ContentState;
  config?: Config;
}

/**
 * RichText component - renders Wagtail/Draft.js ContentState to React elements.
 *
 * Uses a two-pass approach:
 * 1. Build an intermediate tree using command-based state machines
 * 2. Render the tree to React elements
 *
 * This approach correctly handles:
 * - Overlapping inline styles
 * - Entities wrapping styles (not vice versa)
 * - Nested lists with arbitrary depth
 * - Composite decorators (regex-based text transformations)
 */
export default function RichText({
  data,
  config = {},
}: RichTextProps): ReactElement {
  // Reset key counter for deterministic server rendering
  resetKeyCounter();

  // Merge user config with defaults
  const mergedConfig: RenderConfig = {
    blockMap: { ...BLOCK_MAP, ...config.blockMap },
    styleMap: { ...STYLE_MAP, ...config.styleMap },
    entityDecorators: { ...ENTITY_DECORATORS, ...config.entityDecorators },
    compositeDecorators:
      config.compositeDecorators ?? COMPOSITE_DECORATORS,
  };

  // Build tree and render to React
  const tree = render(data, mergedConfig);
  return <>{renderToReact(tree)}</>;
}

// Re-export types for convenience
export type { ContentState, Config, CompositeDecorator } from "./types";
export {
  BLOCK_MAP,
  STYLE_MAP,
  ENTITY_DECORATORS,
  COMPOSITE_DECORATORS,
} from "./defaults";
