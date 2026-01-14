import React, { ReactNode } from "react";
import { BlockMap, StyleMap, EntityMap_, CompositeDecorator } from "./types";

/**
 * Default block map - matches draftjs_exporter defaults
 */
export const BLOCK_MAP: BlockMap = {
  unstyled: "p",
  "header-one": "h1",
  "header-two": "h2",
  "header-three": "h3",
  "header-four": "h4",
  "header-five": "h5",
  "header-six": "h6",
  "unordered-list-item": {
    element: "li",
    wrapper: "ul",
    wrapperProps: { className: "bullet-list" },
  },
  "ordered-list-item": {
    element: "li",
    wrapper: "ol",
  },
  blockquote: "blockquote",
  pre: "pre",
  "code-block": CodeBlock,
  atomic: RenderChildren,
};

/**
 * Default style map - matches draftjs_exporter defaults
 */
export const STYLE_MAP: StyleMap = {
  BOLD: "strong",
  CODE: "code",
  ITALIC: "em",
  UNDERLINE: "u",
  STRIKETHROUGH: "s",
  SUPERSCRIPT: "sup",
  SUBSCRIPT: "sub",
  MARK: "mark",
  QUOTATION: "q",
  SMALL: "small",
  SAMPLE: "samp",
  INSERT: "ins",
  DELETE: "del",
  KEYBOARD: "kbd",
};

/**
 * Default entity decorators
 */
export const ENTITY_DECORATORS: EntityMap_ = {
  LINK: LinkComponent,
  IMAGE: ImageComponent,
  EMBED: EmbedComponent,
  HORIZONTAL_RULE: HorizontalRuleComponent,
};

/**
 * Default composite decorators - just newline handling
 */
export const COMPOSITE_DECORATORS: CompositeDecorator[] = [
  {
    strategy: /\n/g,
    component: ({ block, children }) => {
      // Don't convert newlines to <br/> in code blocks - preserve actual newlines
      const blockType = "type" in block ? block.type : "unstyled";
      if (blockType === "code-block" || blockType === "pre") {
        return <>{children}</>;
      }
      return <br />;
    },
  },
];

// Component implementations

function CodeBlock({ children }: { children?: ReactNode }) {
  return (
    <pre>
      <code>{children}</code>
    </pre>
  );
}

function RenderChildren({ children }: { children?: ReactNode }) {
  return <>{children}</>;
}

function LinkComponent({
  url,
  href,
  children,
  entity,
  ...rest
}: {
  url?: string;
  href?: string;
  children?: ReactNode;
  entity?: unknown;
  [key: string]: unknown;
}) {
  // Support both 'url' and 'href' for link data
  const linkUrl = url ?? href;
  return (
    <a href={linkUrl} {...rest}>
      {children}
    </a>
  );
}

function ImageComponent({
  src,
  alt,
  width,
  height,
}: {
  src: string;
  alt?: string;
  width?: number;
  height?: number;
}) {
  return <img src={src} alt={alt} width={width} height={height} />;
}

function EmbedComponent({
  html,
  children,
}: {
  html?: string;
  children?: ReactNode;
}) {
  if (!html) return <>{children}</>;
  return <div dangerouslySetInnerHTML={{ __html: html }} />;
}

function HorizontalRuleComponent() {
  return <hr />;
}
