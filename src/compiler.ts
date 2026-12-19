import { Parser } from 'acorn';
import jsx from 'acorn-jsx';
import { transform } from 'sucrase';
import { catalog, limit } from './index.js';
import { version, type Program } from './protocol.js';

const JS = Parser.extend(jsx());
const options = { ecmaVersion: 'latest' } as const;
const lower = (source: string) => transform(source, { transforms: ['jsx'], jsxPragma: 'h', production: true }).code;

// Find the latest complete JSX child. Acorn handles strings, templates, regexps
// and nested callbacks. Never synthesize the missing part of a JS expression.
function jsxPrefix(input: string) {
  const frames: string[] = [];
  let end = 0, suffix = '', previous = '', tag = '', closing = false;
  let expression = 0, tagStart = false;
  function save(pos: number) {
    end = pos;
    suffix = frames.slice().reverse().map(name => `</${name}>`).join('');
  }
  try {
    // '<' flushes otherwise pending text. Do not consume it as real input.
    for (const token of JS.tokenizer(input + '<', options)) {
      const t = token.type.label;
      if (token.end > input.length) break;
      if (expression) {
        if (t === '{' || t === '${') expression++;
        if (t === '}' && !--expression && !tagStart) save(token.end);
      } else if (t === '{') expression++;
      else if (t === 'jsxTagStart') { tagStart = true; tag = ''; closing = false; }
      else if (t === '/' && previous === 'jsxTagStart') closing = true;
      else if (t === 'jsxName' && !tag) tag = input.slice(token.start, token.end);
      else if (t === 'jsxTagEnd') {
        if (!tag || frames.length > limit.depth) break;
        if (closing) { if (frames.pop() !== tag) break; }
        else if (previous !== '/') frames.push(tag);
        tagStart = false;
        save(token.end);
        if (!frames.length) return { code: input.slice(0,end), end, complete: true };
      } else if (t === 'jsxText') save(token.end);
      previous = t;
    }
  } catch { /* wait for the rest of this token */ }
  return { code: input.slice(0,end) + suffix, end, complete: false };
}

// Legacy App format. Ignore returns from helpers; a later return may follow an
// early branch. Variables holding JSX can display before the final return.
function checkpoint(source: string) {
  let depth = 0, app = false, skip = 0, result: string | undefined;
  const recent: string[] = [];
  try {
    for (const token of JS.tokenizer(source,options)) {
      const t = token.type.label;
      if (token.start < skip) continue;
      if (t === '{' || t === '${') {
        if (!depth && recent.slice(-4).join(' ') === 'function App ( )') app = true;
        depth++;
      } else if (t === '}' && --depth === 0 && app) return source.slice(0,token.end);
      if (app && depth === 1 && t === 'jsxTagStart') {
        const match = (recent.join(' ')+' ').match(/(?:\breturn|\b(?:const|let|var) ([\w$]+) =) ((?:\( )*)$/);
        if (match) {
          const fragment = jsxPrefix(source.slice(token.start));
          if (!fragment.end) break;
          const finish = match[1] ? `;return ${match[1]};}` : ';}';
          result = source.slice(0,token.start) + fragment.code + ')'.repeat(match[2].length/2) + finish;
          if (!fragment.complete) break;
          skip = token.start + fragment.end;
        }
      }
      recent.push(source.slice(token.start,token.end));
      if (recent.length > 12) recent.shift();
    }
  } catch { /* incomplete token */ }
  return result;
}

export function compile(source: string, streaming = false): string | undefined {
  if (source.length > limit.source) throw new RangeError('Source limit exceeded');
  const candidate = streaming ? checkpoint(source) : source;
  if (!candidate) {
    if (streaming) return;
    throw new SyntaxError('Empty program');
  }
  try {
    JS.parse(candidate, options);
    return lower(candidate);
  } catch (error) { if (!streaming) throw error; }
}

// Document mode compiles append-only, independent top-level blocks. Only the
// unfinished tail is scanned again. Prose becomes literals, never program text.
function prose(line: string) {
  const heading = /^#{1,6}\s+(.+)/.exec(line);
  if (heading) return `h('title',null,${JSON.stringify(heading[1])})`;
  if (/^---\s*$/.test(line)) return `h('divider',null)`;
  return `h('text',null,${JSON.stringify(line.replace(/^[-*+]\s+/, '• '))})`;
}

export function createCompiler(format: 'app'|'document' = 'app') {
  let source = '', offset = 0, committed = '', last = '';
  function document(streaming: boolean) {
    let tail = '';
    while (offset < source.length) {
      const rest = source.slice(offset);
      let consumed = 0, statement = '', complete = false;
      const first = rest.split('\n',1)[0].replace(/\r$/, '');
      if (rest.startsWith('~~~') || rest.startsWith('```')) {
        const marker = rest.slice(0,3);
        const close = rest.indexOf('\n'+marker);
        if (close < 0) {
          if (!streaming) throw SyntaxError('Unclosed code block');
          break;
        }
        const body = rest.slice(rest.indexOf('\n')+1,close);
        if (first === '~~~ui-script') {
          JS.parse(body,options);
          statement = lower(body) + '\n;';
        } else statement = `__parts.push(h('code',null,${JSON.stringify(body)}));`;
        consumed = close + 4;
        complete = true;
      } else if (/^<[a-z]/.test(rest)) {
        const tag = /^<([\w-]+)(?=[\s/>])/.exec(rest)?.[1];
        if (!tag && streaming) break;
        if (!tag || !Object.hasOwn(catalog,tag)) throw SyntaxError('Unknown component');
        const fragment = jsxPrefix(rest);
        if (!fragment.complete && !streaming) throw SyntaxError('Unclosed component');
        if (!fragment.end) break;
        statement = `__parts.push(${lower(fragment.code)});`;
        consumed = fragment.end;
        complete = fragment.complete;
      } else {
        const newline = rest.indexOf('\n');
        complete = newline !== -1 || !streaming;
        if (!complete && /^(?:~{1,2}|`{1,2}|<)$/.test(first)) break;
        consumed = newline === -1 ? rest.length : newline+1;
        if (first.trim()) statement = `__parts.push(${prose(first)});`;
      }
      if (!complete) { tail = statement; break; }
      offset += consumed;
      committed += statement + '\n';
      if (committed.length > 120000) throw RangeError('Program limit');
    }
    if (!committed && !tail && streaming) return;
    return `function App(){const __parts=[];\n${committed}${tail}\nreturn h('box',null,__parts);}`;
  }
  function update(next: string, streaming = true): Program | undefined {
    if (next.length > limit.source) throw RangeError('Source limit exceeded');
    if (!next.startsWith(source)) { offset = 0; committed = ''; last = ''; }
    source = next;
    const code = format === 'document' ? document(streaming) : compile(source,streaming);
    if (!code || (streaming && code === last)) return;
    last = code;
    return { version, code, streaming };
  }
  return { update, push: (chunk: string, done = false) => update(source+chunk,!done), get consumed() { return offset; } };
}
