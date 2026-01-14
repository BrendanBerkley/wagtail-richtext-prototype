import RichTextV1 from "../components/RichText";
import RichTextV3 from "../components/RichText3";
import { defaultFeatures } from "../components/RichText/features";
import {
  STYLE_MAP,
  COMPOSITE_DECORATORS,
  CompositeDecorator,
} from "../components/RichText3";
import testCases from "../test_cases.json";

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

// Config for v1
const v1Features: typeof defaultFeatures = {
  ...defaultFeatures,
  styles: {
    ...defaultFeatures.styles,
    KBD: "kbd",
    HIGHLIGHT: (props) => (
      <strong style={{ textDecoration: "underline" }} {...props} />
    ),
  },
};

// Config for v3
const v3Config = {
  styleMap: {
    ...STYLE_MAP,
    KBD: "kbd",
    HIGHLIGHT: {
      element: "strong",
      props: { style: { textDecoration: "underline" } },
    },
  },
  compositeDecorators: [
    ...COMPOSITE_DECORATORS,
    linkifyDecorator,
    hashtagDecorator,
  ],
};

export default function ComparePage() {
  return (
    <div style={{ fontFamily: "system-ui, sans-serif", padding: "20px" }}>
      <h1>RichText Comparison: Expected vs v1 vs v3</h1>
      <p style={{ color: "#666", marginBottom: "30px" }}>
        Comparing Python draftjs_exporter expected output against v1 (original)
        and v3 (new command-based implementation).
      </p>

      {testCases.map((testCase, i) => (
        <div
          key={i}
          style={{
            marginBottom: "40px",
            borderBottom: "1px solid #eee",
            paddingBottom: "30px",
          }}
        >
          <h2 style={{ marginBottom: "15px" }}>{testCase.label}</h2>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr 1fr",
              gap: "15px",
            }}
          >
            {/* v1 */}
            <div>
              <h3
                style={{
                  color: "#e74c3c",
                  borderBottom: "2px solid #e74c3c",
                  paddingBottom: "5px",
                  fontSize: "14px",
                }}
              >
                v1 (Original)
              </h3>
              <div
                style={{
                  border: "1px solid #e74c3c",
                  padding: "10px",
                  borderRadius: "4px",
                  backgroundColor: "#f8f9fa",
                  minHeight: "50px",
                }}
              >
                <RichTextV1
                  data={testCase.content_state as any}
                  features={v1Features}
                />
              </div>
            </div>

            {/* Expected (from Python) */}
            <div>
              <h3
                style={{
                  color: "#3498db",
                  borderBottom: "2px solid #3498db",
                  paddingBottom: "5px",
                  fontSize: "14px",
                }}
              >
                Expected (Python)
              </h3>
              <div
                style={{
                  border: "1px solid #3498db",
                  padding: "10px",
                  borderRadius: "4px",
                  backgroundColor: "#f8f9fa",
                  minHeight: "50px",
                }}
                dangerouslySetInnerHTML={{ __html: testCase.output.string }}
              />
              <details style={{ marginTop: "8px" }}>
                <summary
                  style={{ fontSize: "11px", color: "#666", cursor: "pointer" }}
                >
                  HTML
                </summary>
                <pre
                  style={{
                    fontSize: "10px",
                    background: "#f5f5f5",
                    padding: "8px",
                    overflow: "auto",
                    maxHeight: "150px",
                  }}
                >
                  {testCase.output.string}
                </pre>
              </details>
            </div>

            {/* v3 */}
            <div>
              <h3
                style={{
                  color: "#27ae60",
                  borderBottom: "2px solid #27ae60",
                  paddingBottom: "5px",
                  fontSize: "14px",
                }}
              >
                v3 (New)
              </h3>
              <div
                style={{
                  border: "1px solid #27ae60",
                  padding: "10px",
                  borderRadius: "4px",
                  backgroundColor: "#f8f9fa",
                  minHeight: "50px",
                }}
              >
                <RichTextV3
                  data={testCase.content_state as any}
                  config={v3Config}
                />
              </div>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
