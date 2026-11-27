interface RichMark {
  type: string;
  attrs?: Record<string, string>;
}
interface RichNode {
  type: string;
  text?: string;
  attrs?: Record<string, number>;
  marks?: RichMark[];
  content?: RichNode[];
}
export interface HeadingEdit {
  text: string;
  document: string;
}
interface HeadingRun {
  text: string;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  strike: boolean;
  color: string | null;
  href: string | null;
}
interface HeadingLine {
  runs: HeadingRun[];
  marker: string;
  depth: number;
}

export function safeHeadingLink(value: unknown): string | null {
  if (typeof value !== 'string' || !value || /[\s\u0000-\u001f\u007f]/.test(value)) return null;
  if (/^(?:https?:\/\/|mailto:|tel:)/i.test(value)) return value;
  if (/^\/(?![\/\\])/.test(value) && !value.includes('\\')) return value;
  return /^#[^\s]*$/.test(value) ? value : null;
}

function safeHeadingColor(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  if (/^#[\da-f]{6}$/i.test(value)) return value;
  const rgb = value.match(/^rgb\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*\)$/i);
  return rgb && rgb.slice(1).every(part => Number(part) <= 255) ? value : null;
}

// Read a small document schema, never arbitrary HTML, attributes or CSS.
export function readHeadingDocument(value: string): RichNode | null {
  if (!value || value.length > 20000) return null;
  try {
    let count = 0;
    const visit = (node: unknown, depth: number): RichNode => {
      if (!node || typeof node !== 'object' || depth > 16 || ++count > 2000)
        throw new Error('Invalid heading');
      const source = node as Record<string, unknown>;
      const type = source['type'];
      if (
        typeof type !== 'string' ||
        !['doc', 'paragraph', 'text', 'hardBreak', 'bulletList', 'orderedList', 'listItem'].includes(type)
      )
        throw new Error('Invalid node');
      const result: RichNode = { type };
      if (type === 'text') {
        if (typeof source['text'] !== 'string') throw new Error('Invalid text');
        result.text = source['text'];
        result.marks = (Array.isArray(source['marks']) ? source['marks'] : []).flatMap(
          (mark: unknown): RichMark[] => {
            if (!mark || typeof mark !== 'object') return [];
            const entry = mark as { type?: string; attrs?: Record<string, unknown> };
            if (['bold', 'italic', 'underline', 'strike'].includes(entry.type || ''))
              return [{ type: entry.type! }];
            if (entry.type === 'link') {
              const href = safeHeadingLink(entry.attrs?.['href']);
              return href ? [{ type: 'link', attrs: { href } }] : [];
            }
            if (entry.type === 'textStyle') {
              const color = safeHeadingColor(entry.attrs?.['color']);
              return color ? [{ type: 'textStyle', attrs: { color } }] : [];
            }
            return [];
          }
        );
      } else if (type !== 'hardBreak') {
        result.content = (Array.isArray(source['content']) ? source['content'] : []).map(child =>
          visit(child, depth + 1)
        );
      }
      if (type === 'orderedList') {
        const start = (source['attrs'] as { start?: unknown } | undefined)?.start;
        result.attrs = {
          start:
            typeof start === 'number' && Number.isInteger(start) && start > 0 && start < 10000 ? start : 1
        };
      }
      return result;
    };
    const document = visit(JSON.parse(value), 0);
    return document.type === 'doc' ? document : null;
  } catch {
    return null;
  }
}

export function plainHeadingDocument(text: string): RichNode {
  return {
    type: 'doc',
    content: text
      .split(/\r?\n/)
      .map(line => ({ type: 'paragraph', content: line ? [{ type: 'text', text: line }] : [] }))
  };
}

export function headingLines(document: RichNode): HeadingLine[] {
  const lines: HeadingLine[] = [];
  const run = (node: RichNode): HeadingRun => {
    const marks = node.marks || [];
    return {
      text: node.type === 'hardBreak' ? '\n' : node.text || '',
      bold: marks.some(mark => mark.type === 'bold'),
      italic: marks.some(mark => mark.type === 'italic'),
      underline: marks.some(mark => mark.type === 'underline'),
      strike: marks.some(mark => mark.type === 'strike'),
      color: marks.find(mark => mark.type === 'textStyle')?.attrs?.['color'] || null,
      href: marks.find(mark => mark.type === 'link')?.attrs?.['href'] || null
    };
  };
  const visit = (node: RichNode, depth = 0, marker = '') => {
    if (node.type === 'paragraph') {
      lines.push({ runs: (node.content || []).map(run), marker, depth });
    } else if (node.type === 'orderedList' || node.type === 'bulletList') {
      (node.content || []).forEach((item, index) =>
        visit(
          item,
          depth + 1,
          node.type === 'bulletList' ? '•' : String((node.attrs?.['start'] || 1) + index) + '.'
        )
      );
    } else {
      (node.content || []).forEach((child, index) => visit(child, depth, index === 0 ? marker : ''));
    }
  };
  visit(document);
  return lines;
}
