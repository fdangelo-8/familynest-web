/*
 * The smallest XML reader the CalDAV answers need (#36 §4), with no package.
 * It reads once from left to right with `indexOf` (never a regular expression
 * that backtracks on the whole answer), keeps only the local name of every
 * element and refuses what it does not need: a DOCTYPE, a tag that does not
 * close, more depth or more elements than a real answer has.
 */

export type XmlNode = {
  /** Local name, without the namespace prefix, lower case */
  name: string;
  /** Only the `name` attribute is read (`<comp name="VEVENT"/>`) */
  nameAttribute: string | null;
  children: XmlNode[];
  text: string;
};

const MAX_DEPTH = 64;
const MAX_NODES = 300_000;
const MAX_TAG_LENGTH = 4_096;
const ENTITIES: Record<string, string> = {
  lt: "<",
  gt: ">",
  amp: "&",
  quot: '"',
  apos: "'",
};

function decodeEntities(text: string): string {
  if (!text.includes("&")) return text;
  const out: string[] = [];
  let from = 0;
  for (;;) {
    const amp = text.indexOf("&", from);
    if (amp === -1) break;
    out.push(text.slice(from, amp));
    // An entity is short: look only a few characters ahead.
    const length = text.slice(amp + 1, amp + 12).indexOf(";");
    let decoded: string | undefined;
    if (length > 0) {
      const body = text.slice(amp + 1, amp + 1 + length);
      if (body.startsWith("#")) {
        const code =
          body[1] === "x"
            ? Number.parseInt(body.slice(2), 16)
            : Number(body.slice(1));
        if (Number.isInteger(code) && code >= 0 && code <= 0x10ffff) {
          decoded = String.fromCodePoint(code);
        }
      } else {
        decoded = ENTITIES[body];
      }
    }
    if (decoded === undefined) {
      out.push("&");
      from = amp + 1;
    } else {
      out.push(decoded);
      from = amp + length + 2;
    }
  }
  out.push(text.slice(from));
  return out.join("");
}

// The `>` that ends the tag starting at `start`, skipping quoted attributes.
function tagEnd(source: string, start: number): number {
  let quote = "";
  const limit = Math.min(source.length, start + MAX_TAG_LENGTH);
  for (let i = start; i < limit; i += 1) {
    const c = source[i];
    if (quote) {
      if (c === quote) quote = "";
    } else if (c === '"' || c === "'") {
      quote = c;
    } else if (c === ">") {
      return i;
    }
  }
  return -1;
}

function localName(tag: string): string {
  return tag.slice(tag.indexOf(":") + 1).toLowerCase();
}

/** The root element, or null when the text is not a whole XML document. */
export function parseXml(source: string): XmlNode | null {
  const top: XmlNode = {
    name: "",
    nameAttribute: null,
    children: [],
    text: "",
  };
  const stack: XmlNode[] = [top];
  const current = () => stack[stack.length - 1] as XmlNode;
  let position = 0;
  let nodes = 0;

  while (position < source.length) {
    const lt = source.indexOf("<", position);
    const end = lt === -1 ? source.length : lt;
    if (end > position) {
      current().text += decodeEntities(source.slice(position, end));
    }
    if (lt === -1) break;

    if (source.startsWith("<!--", lt)) {
      const close = source.indexOf("-->", lt + 4);
      if (close === -1) return null;
      position = close + 3;
      continue;
    }
    if (source.startsWith("<![CDATA[", lt)) {
      const close = source.indexOf("]]>", lt + 9);
      if (close === -1) return null;
      current().text += source.slice(lt + 9, close);
      position = close + 3;
      continue;
    }
    if (source.startsWith("<?", lt)) {
      const close = source.indexOf("?>", lt + 2);
      if (close === -1) return null;
      position = close + 2;
      continue;
    }
    // No DOCTYPE, so no entity of the document is ever expanded.
    if (source.startsWith("<!", lt)) return null;

    const close = tagEnd(source, lt + 1);
    if (close === -1) return null;
    const inner = source.slice(lt + 1, close);
    position = close + 1;

    if (inner.startsWith("/")) {
      if (stack.length < 2) return null;
      if (localName(inner.slice(1).trim()) !== current().name) return null;
      stack.pop();
      continue;
    }

    const selfClosing = inner.endsWith("/");
    const body = selfClosing ? inner.slice(0, -1) : inner;
    const space = body.search(/\s/);
    const tag = space === -1 ? body : body.slice(0, space);
    if (!tag) return null;
    const attribute = /\sname\s?=\s?(?:"([^"]*)"|'([^']*)')/.exec(body);
    const node: XmlNode = {
      name: localName(tag),
      nameAttribute: attribute?.[1] ?? attribute?.[2] ?? null,
      children: [],
      text: "",
    };
    nodes += 1;
    if (nodes > MAX_NODES) return null;
    current().children.push(node);
    if (!selfClosing) {
      stack.push(node);
      if (stack.length > MAX_DEPTH) return null;
    }
  }

  if (stack.length !== 1) return null;
  return top.children[0] ?? null;
}

export function childrenOf(node: XmlNode | undefined, name: string): XmlNode[] {
  return node ? node.children.filter((child) => child.name === name) : [];
}

export function childOf(
  node: XmlNode | undefined,
  name: string,
): XmlNode | undefined {
  return node?.children.find((child) => child.name === name);
}
