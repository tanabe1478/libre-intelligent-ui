export function parse(text: string) {
  const m = /(?:^|\n\n)\[pi-(mermaid|chart|ui)\]: # '([^']{1,16000})'\s*$/.exec(
    text.trimEnd(),
  );
  return m ? [m[1], m[2]] : null;
}
