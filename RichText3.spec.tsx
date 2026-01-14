import testCases from "./test_cases.json";
import ReactDOMServer from "react-dom/server";
import RichText, {
  CompositeDecorator,
  COMPOSITE_DECORATORS,
  STYLE_MAP,
} from "./components/RichText3";

// Composite decorators matching Python test config
const linkifyDecorator: CompositeDecorator = {
  strategy: /https?:\/\/[^\s]+|www\.[^\s]+/g,
  component: ({ match, block, children }) => {
    if ("type" in block && block.type === "code-block") {
      return <>{children}</>;
    }
    const url = match[0];
    const href = url.startsWith("www.") ? `http://${url}` : url;
    return <a href={href}>{children}</a>;
  },
};

const hashtagDecorator: CompositeDecorator = {
  strategy: /#\w+/g,
  component: ({ block, children }) => {
    if ("type" in block && block.type === "code-block") {
      return <>{children}</>;
    }
    return <span className="hashtag">{children}</span>;
  },
};

// Test config matching Python's test_exports.py
const testConfig = {
  compositeDecorators: [
    ...COMPOSITE_DECORATORS,
    linkifyDecorator,
    hashtagDecorator,
  ],
  styleMap: {
    ...STYLE_MAP,
    KBD: "kbd",
    HIGHLIGHT: {
      element: "strong",
      props: { style: { textDecoration: "underline" } },
    },
  },
};

describe("RichText3 - draftjs_exporter test cases", () => {
  for (const testCase of testCases) {
    it(testCase.label, () => {
      const received = ReactDOMServer.renderToStaticMarkup(
        <RichText data={testCase.content_state as any} config={testConfig} />
      );
      const expected = testCase.output.string_compat;
      expect(received).toMatch(expected);
    });
  }
});
