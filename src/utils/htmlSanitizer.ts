const ALLOWED_TAGS = new Set([
  'b', 'strong', 'i', 'em', 'u', 's', 'strike', 'del', 'ins',
  'sub', 'sup', 'br', 'hr', 'p', 'div', 'span', 'font',
  'ul', 'ol', 'li', 'blockquote', 'code', 'pre',
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
  'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td', 'a',
]);

const DROP_WITH_CONTENT_TAGS = new Set([
  'script', 'style', 'iframe', 'frame', 'frameset', 'object', 'embed',
  'applet', 'link', 'meta', 'base', 'svg', 'math', 'noscript', 'template',
  'form', 'input', 'textarea', 'select', 'button',
]);

const ALLOWED_CSS_PROPS = new Set([
  'color', 'background-color', 'font-size', 'font-family', 'font-weight',
  'font-style', 'text-decoration', 'text-align', 'line-height',
  'vertical-align', 'letter-spacing',
]);

const sanitizeStyleAttr = (rawStyle: string): string => {
  const lower = rawStyle.toLowerCase();
  if (lower.includes('expression(') || lower.includes('url(') || lower.includes('@import') || lower.includes('javascript:') || lower.includes('-moz-binding')) {
    return '';
  }
  const safeDeclarations: string[] = [];
  rawStyle.split(';').forEach((decl) => {
    const colonIdx = decl.indexOf(':');
    if (colonIdx <= 0) return;
    const prop = decl.slice(0, colonIdx).trim().toLowerCase();
    const val = decl.slice(colonIdx + 1).trim();
    if (!ALLOWED_CSS_PROPS.has(prop) || !val) return;
    const valLower = val.toLowerCase();
    if (valLower.includes('url(') || valLower.includes('expression(') || valLower.includes('javascript:')) return;
    safeDeclarations.push(`${prop}: ${val}`);
  });
  return safeDeclarations.join('; ');
};

const isSafeHref = (href: string): boolean => {
  const cleaned = Array.from(href)
    .filter((ch) => {
      const code = ch.charCodeAt(0);
      return code > 32 && code !== 127;
    })
    .join('')
    .toLowerCase();
  if (!cleaned) return false;
  if (cleaned.startsWith('#') || cleaned.startsWith('/')) return !cleaned.startsWith('//');
  return (
    cleaned.startsWith('http://') ||
    cleaned.startsWith('https://') ||
    cleaned.startsWith('mailto:') ||
    cleaned.startsWith('tel:')
  );
};

const cleanNode = (node: Node, doc: Document): Node | null => {
  if (node.nodeType === Node.TEXT_NODE) {
    return doc.createTextNode(node.textContent || '');
  }
  if (node.nodeType !== Node.ELEMENT_NODE) {
    return null;
  }

  const el = node as Element;
  const tag = el.tagName.toLowerCase();

  if (DROP_WITH_CONTENT_TAGS.has(tag)) {
    return null;
  }

  if (!ALLOWED_TAGS.has(tag)) {
    const frag = doc.createDocumentFragment();
    Array.from(el.childNodes).forEach((child) => {
      const cleanedChild = cleanNode(child, doc);
      if (cleanedChild) frag.appendChild(cleanedChild);
    });
    return frag;
  }

  const outEl = doc.createElement(tag);

  if (tag === 'font') {
    const color = el.getAttribute('color');
    const face = el.getAttribute('face');
    const size = el.getAttribute('size');
    if (color && /^[#a-zA-Z0-9(),.\s%]+$/.test(color)) outEl.setAttribute('color', color);
    if (face && /^[a-zA-Z0-9\s,'-]+$/.test(face)) outEl.setAttribute('face', face);
    if (size && /^[+-]?[1-7]$/.test(size)) outEl.setAttribute('size', size);
  }

  const align = el.getAttribute('align');
  if (align && /^(left|right|center|justify)$/i.test(align.trim())) {
    outEl.setAttribute('align', align.trim().toLowerCase());
  }

  if (tag === 'td' || tag === 'th') {
    const colspan = el.getAttribute('colspan');
    const rowspan = el.getAttribute('rowspan');
    if (colspan && /^\d+$/.test(colspan)) outEl.setAttribute('colspan', colspan);
    if (rowspan && /^\d+$/.test(rowspan)) outEl.setAttribute('rowspan', rowspan);
  }

  const style = el.getAttribute('style');
  if (style) {
    const safeStyle = sanitizeStyleAttr(style);
    if (safeStyle) outEl.setAttribute('style', safeStyle);
  }

  if (tag === 'a') {
    const href = el.getAttribute('href') || '';
    if (isSafeHref(href)) {
      outEl.setAttribute('href', href.trim());
      outEl.setAttribute('rel', 'noopener noreferrer');
      outEl.setAttribute('target', '_blank');
    }
  }

  Array.from(el.childNodes).forEach((child) => {
    const cleanedChild = cleanNode(child, doc);
    if (cleanedChild) outEl.appendChild(cleanedChild);
  });

  return outEl;
};

/**
 * Sanitize untrusted/editor HTML using native DOM parsing and a strict formatting-tag allowlist.
 */
export const sanitizeHtml = (dirty: string): string => {
  if (!dirty) return '';
  if (typeof DOMParser === 'undefined') {
    return dirty.replace(/<[^>]*>/g, '');
  }
  const parser = new DOMParser();
  const parsed = parser.parseFromString(dirty, 'text/html');
  const container = parsed.createElement('div');
  Array.from(parsed.body.childNodes).forEach((child) => {
    const cleaned = cleanNode(child, parsed);
    if (cleaned) container.appendChild(cleaned);
  });
  return container.innerHTML;
};

/**
 * Convert plain text safely into HTML-escaped string for editor insertion.
 */
export const escapeHtmlText = (text: string): string =>
  text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

/**
 * Decode HTML entities and strip markup to obtain clean plain text.
 */
export const htmlToPlainText = (html: string): string => {
  if (!html) return '';
  if (typeof DOMParser === 'undefined') {
    return html.replace(/<[^>]*>?/gm, '');
  }
  const parser = new DOMParser();
  const parsed = parser.parseFromString(html, 'text/html');
  return (parsed.body.textContent || '').replace(/\u00a0/g, ' ');
};
