import { Parser } from 'acorn';
import jsx from 'acorn-jsx';
import { transform } from 'sucrase';
import { limit } from './index.js';

const JS = Parser.extend(jsx());
const options = { ecmaVersion: 'latest' } as const;

// A checkpoint ends at a JSX child boundary, never inside an attribute, string,
// callback, or map expression. A synthetic '<' flushes Acorn's pending JSX text.
function checkpoint(input: string) {
  const frames: string[] = [];
  let suffix = '', prefix = '', previous = '', tag = '', closing = false;
  let expression = 0, tagStart = false, returning = false, parens = 0;
  function save(end: number) {
    prefix = input.slice(0, end);
    suffix = frames.slice().reverse().map(name => `</${name}>`).join('') + ')'.repeat(parens) + ';}';
  }
  try {
    for (const token of JS.tokenizer(input + '<', options)) {
      const t = token.type.label;
      if (token.end > input.length) break;
      if (expression) {
        if (t === '{' || t === '${') expression++;
        if (t === '}' && !--expression && !tagStart) save(token.end);
      } else if (!frames.length && !tagStart && !(returning && t === 'jsxTagStart')) {
        if (t === 'return') { returning = true; parens = 0; }
        else if (returning && t === '(') parens++;
        else returning = false;
      } else if (t === '{') expression++;
      else if (t === 'jsxTagStart') { tagStart = true; tag = ''; closing = false; }
      else if (t === '/' && previous === 'jsxTagStart') closing = true;
      else if (t === 'jsxName' && !tag) tag = input.slice(token.start, token.end);
      else if (t === 'jsxTagEnd') {
        if (!tag || frames.length > 12) break;
        if (closing) { if (frames.pop() !== tag) break; }
        else if (previous !== '/') frames.push(tag);
        tagStart = false;
        save(token.end);
        if (!frames.length) break;
      } else if (t === 'jsxText') save(token.end);
      previous = t;
    }
  } catch { /* a token may straddle the next chunk */ }
  return prefix ? prefix + suffix : undefined;
}

/** Pass cumulative source, not Markdown. Undefined means wait for more input. */
export function compile(source: string, streaming = false): string | undefined {
  if (source.length > limit.source) throw new RangeError('Source limit exceeded');
  const candidate = streaming ? checkpoint(source) : source;
  if (!candidate) {
    if (streaming) return;
    throw new SyntaxError('Empty program');
  }
  try {
    JS.parse(candidate, options);
    return transform(candidate, { transforms: ['jsx'], jsxPragma: 'h', production: true }).code;
  } catch (error) {
    if (!streaming) throw error;
  }
}
