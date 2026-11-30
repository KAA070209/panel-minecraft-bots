import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';

const root = 'C:/panel-minecraft-bots/frontend';
const files = [];
function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === '.next') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (/\.(tsx|jsx)$/.test(entry.name)) files.push(full);
  }
}
walk(root);

// Elements whose content model is "phrasing content only" and which the HTML
// parser will restructure when given block content.
const PHRASING_ONLY = new Set(['p', 'span', 'a', 'button', 'label', 'summary', 'dt', 'figcaption', 'strong', 'em', 'code', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6']);
const BLOCK = new Set(['div', 'p', 'ul', 'ol', 'li', 'section', 'article', 'form', 'table', 'blockquote', 'pre', 'figure', 'header', 'footer', 'nav', 'aside', 'main', 'fieldset', 'dl', 'hr', 'details', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'tr', 'td', 'th', 'thead', 'tbody']);
const INTERACTIVE = new Set(['a', 'button', 'input', 'select', 'textarea']);

function tagName(node) {
  const t = node.tagName;
  if (!t) return null;
  return t.getText ? t.getText() : null;
}

const report = [];

for (const file of files) {
  const src = fs.readFileSync(file, 'utf8');
  const sf = ts.createSourceFile(file, src, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);

  function visit(node, stack) {
    if (ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node)) {
      const name = tagName(node);
      if (name) {
        const lower = name.toLowerCase() === 'link' ? 'a' : name.toLowerCase();
        const open = lower;

        // HTML parser auto-close rules
        if (open === 'p') {
          for (const parent of stack) {
            if (parent === 'p') report.push({ file, node, kind: 'nested <p>' });
          }
        }
        if (open === 'a') {
          for (const parent of stack) if (parent === 'a' && name === 'a') report.push({ file, node, kind: 'nested <a>' });
        }
        if (open === 'button') {
          for (const parent of stack) if (parent === 'button') report.push({ file, node, kind: 'nested <button>' });
        }
        if (open === 'form') {
          for (const parent of stack) if (parent === 'form') report.push({ file, node, kind: 'nested <form>' });
        }

        // invalid content model (browser restructures p only)
        if (open === 'p' && BLOCK.has(lower)) {
          // p as block inside p handled above
        }
        if (stack.length > 0) {
          const parent = stack[stack.length - 1];
          if (parent === 'p' && BLOCK.has(lower)) {
            report.push({ file, node, kind: `<p> contains <${lower}>` });
          }
          if (parent === 'p' && lower === 'div') report.push({ file, node, kind: '<p> contains <div>' });
          if (PHRASING_ONLY.has(parent) && INTERACTIVE.has(lower) && parent !== 'a') {
            // phrasing-only parent containing interactive element
          }
        }
      }
    }

    const nextStack = ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node)
      ? [...stack, (tagName(node) || '').toLowerCase()]
      : stack;

    if (ts.isJsxElement(node)) {
      for (const child of node.children) visit(child, nextStack);
    } else if (ts.isJsxSelfClosingElement(node) || ts.isJsxFragment(node)) {
      for (const child of node.children || []) visit(child, nextStack);
    } else {
      ts.forEachChild(node, (child) => visit(child, stack));
    }
  }

  visit(sf, []);
}

const seen = new Set();
for (const r of report) {
  const pos = ts.getLineAndCharacterOfPosition(r.node.getSourceFile(), r.node.getStart());
  const key = `${r.file}:${pos.line}`;
  if (seen.has(key)) continue;
  seen.add(key);
  console.log(`${r.file.replace(root, '')}:${pos.line + 1}  ${r.kind}`);
}
console.log('total', seen.size);

