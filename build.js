#!/usr/bin/env node
/*
 * Static site builder for updatesgo.network
 * Reads the design templates in design/*.dc.html and writes plain HTML, CSS and JS to public/.
 * Usage: node build.js
 */
const fs = require('fs');
const path = require('path');
const { parseDocument } = require('htmlparser2');

const ROOT = __dirname;
const SRC = path.join(ROOT, 'design');
const SEO = path.join(ROOT, 'seo');
const OUT = path.join(ROOT, 'public');
const ORIGIN = 'https://updatesgo.network';
const FONTS = 'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=Plus+Jakarta+Sans:wght@500;600;700;800&display=swap';
// Stand-ins for the asset versions; the run step swaps in content hashes once site.css is built.
const ASSET_V = { css: '__CSS_VERSION__', js: '__JS_VERSION__' };

const read = (p) => fs.readFileSync(p, 'utf8');
const write = (p, s) => { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, s); };
const escText = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const escAttr = (s) => escText(s).replace(/"/g, '&quot;');

/* ---------- page map ---------- */
const pagesJson = read(path.join(SRC, 'SEO-Sheet.dc.html')).match(/\/\*JSON:pages\*\/([\s\S]*?)\/\*END:pages\*\//)[1];
const PAGES = JSON.parse(pagesJson);
const sitePath = (p) => (p === '/' ? '/' : p.replace(/\/$/, '') + '/');
const HREF = {};
PAGES.forEach((p) => { HREF[p.file + '.dc.html'] = sitePath(p.path); });
// templates and mobile frames point at their closest real page
Object.assign(HREF, { 'Service.dc.html': '/services/', 'Assessment.dc.html': '/pricing/', 'Legal.dc.html': '/terms/' });

/* ---------- component loading ---------- */
const cache = {};
function load(name) {
  if (cache[name]) return cache[name];
  const raw = read(path.join(SRC, name + '.dc.html'));
  const tpl = raw.match(/<x-dc>([\s\S]*?)<\/x-dc>/)[1];
  const helmet = (tpl.match(/<helmet>([\s\S]*?)<\/helmet>/) || [, ''])[1];
  const css = (helmet.match(/<style>([\s\S]*?)<\/style>/) || [, ''])[1];
  const body = tpl.includes('</helmet>') ? tpl.slice(tpl.indexOf('</helmet>') + 9) : tpl;
  const code = raw.match(/<script type="text\/x-dc"[^>]*>([\s\S]*?)<\/script>/)[1];
  class DCLogic { constructor(props) { this.props = props || {}; this.state = null; } setState() {} }
  const Component = new Function('DCLogic', code + '\nreturn Component;')(DCLogic);
  const dom = parseDocument(body, { withStartIndices: true, withEndIndices: true, lowerCaseTags: false, lowerCaseAttributeNames: false, decodeEntities: false });
  cache[name] = { name, css, dom, Component, raw, body };
  return cache[name];
}

/* ---------- template rendering ---------- */
const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
const CLIENT_FLAGS = new Set(['wide', 'compact', 'megaOpen', 'menuOpen']);
const HOLE = /\{\{\s*([^}]+?)\s*\}\}/g;

function lookup(expr, scope) {
  if (expr === 'true') return true;
  if (expr === 'false') return false;
  let v = scope;
  for (const k of expr.split('.')) { if (v == null) return undefined; v = v[k]; }
  return v;
}
const whole = (s) => { const m = /^\s*\{\{\s*([^}]+?)\s*\}\}\s*$/.exec(s || ''); return m ? m[1] : null; };
const fill = (s, scope, esc) => s.replace(HOLE, (_, e) => { const v = lookup(e, scope); return v == null ? '' : esc(v); });
const kebabToCamel = (s) => s.replace(/-([a-z])/g, (_, c) => c.toUpperCase());

function renderNodes(nodes, scope, ctx) { return nodes.map((n) => renderNode(n, scope, ctx)).join(''); }

function renderNode(node, scope, ctx) {
  if (node.type === 'text') return fill(node.data, scope, escText);
  if (node.type === 'comment') return '';
  if (node.type !== 'tag' && node.type !== 'script' && node.type !== 'style') return '';
  const tag = node.name;
  const at = node.attribs || {};

  if (tag === 'sc-for') {
    const listExpr = whole(at.list);
    const list = lookup(listExpr, scope) || [];
    return list.map((item, i) => {
      const inner = Object.assign(Object.create(scope), { [at.as]: item, $index: i });
      let html = renderNodes(node.children, inner, ctx);
      // filterable lists: tag each item root so the chip filter can show and hide it
      if (ctx.filterable && listExpr === 'items') {
        const tokens = [item.cat, item.tags].filter(Boolean).join(' ');
        html = html.replace(/<li/, '<li data-filter="' + escAttr(tokens) + '"');
      }
      return html;
    }).join('');
  }
  if (tag === 'sc-if') {
    const expr = whole(at.value);
    const inner = () => renderNodes(node.children, scope, ctx);
    if (ctx.name === 'Header' && CLIENT_FLAGS.has(expr)) return '<div class="ug-if ug-if-' + expr + '">' + inner() + '</div>';
    return lookup(expr, scope) ? inner() : '';
  }
  if (tag === 'dc-import') {
    const props = {};
    for (const k of Object.keys(at)) {
      if (k === 'name' || k.startsWith('hint-')) continue;
      const w = whole(at[k]);
      props[kebabToCamel(k)] = w ? lookup(w, scope) : at[k];
    }
    return renderComponent(at.name, props);
  }

  let out = '<' + tag;
  for (const k of Object.keys(at)) {
    if (k.startsWith('hint-')) continue;
    let v = at[k];
    if (/^on[A-Z]/.test(k)) {
      const w = whole(v);
      if (k === 'onClick' && w) out += ' data-act="' + escAttr(w.split('.').pop()) + '"';
      continue;
    }
    v = fill(v, scope, escAttr);
    if (k === 'class') v = v.replace(/\s+/g, ' ').trim();
    if (k === 'href' && !ctx.raw) v = rewriteHref(v);
    if ((k === 'src' || k === 'style') && !ctx.raw) v = v.replace(/(^|\(')photos\//g, '$1/assets/photos/');
    out += ' ' + k + '="' + v + '"';
  }
  if (tag === 'img' && !at.fetchpriority && !ctx.raw) out += ' loading="lazy"';
  out += '>';
  if (VOID.has(tag.toLowerCase())) return out;
  return out + renderNodes(node.children || [], scope, ctx) + '</' + tag + '>';
}

function rewriteHref(v) {
  const m = /^([A-Za-z0-9-]+\.dc\.html)(#.*)?$/.exec(v);
  if (!m) return v;
  if (!(m[1] in HREF)) throw new Error('No site path for ' + m[1]);
  return HREF[m[1]] + (m[2] || '');
}

const used = new Set();
function renderComponent(name, props) {
  const c = load(name);
  used.add(name);
  const vals = new c.Component(props).renderVals() || {};
  const ctx = { name, filterable: name === 'Services' || name === 'Resources' };
  return renderNodes(c.dom.children, vals, ctx);
}

/* ---------- CSS ---------- */
function topRules(css) {
  const rules = []; let depth = 0; let start = 0;
  for (let i = 0; i < css.length; i += 1) {
    if (css[i] === '{') depth += 1;
    else if (css[i] === '}') { depth -= 1; if (depth === 0) { rules.push(css.slice(start, i + 1).trim()); start = i + 1; } }
  }
  return rules.filter(Boolean);
}
function buildCss(names) {
  const seen = new Set(); const out = []; const compact = [];
  for (const n of names) {
    for (const rule of topRules(load(n).css)) {
      if (seen.has(rule)) continue;
      seen.add(rule);
      if (/\.part-\d/.test(rule)) continue; // canvas-only frame helpers
      if (rule.includes('.is-compact')) {
        // canvas "compact" preview mode becomes a real breakpoint
        const m = /^([^{]+)\{([\s\S]*)\}$/.exec(rule);
        const decl = m[2].split(';').filter((d) => d.trim()).map((d) => (/!important/.test(d) ? d : d + '!important')).join(';');
        compact.push(m[1].replace(/\.is-compact/g, '') + '{' + decl + '}');
        continue;
      }
      out.push(rule);
    }
  }
  out.push([
    '/* header states (handled by site.js and media queries) */',
    '.ug-if{display:contents}',
    '.ug-if-compact,.ug-if-megaOpen,.ug-if-menuOpen{display:none}',
    '.ug-mega:hover .ug-if-megaOpen,.ug-mega:focus-within .ug-if-megaOpen,.ug-header.mega-open .ug-if-megaOpen{display:contents}',
    '.ug-mega:hover .ug-chev,.ug-header.mega-open .ug-mega .ug-chev{rotate:180deg}',
    '[data-filter][hidden]{display:none!important}',
    '.ug-form-note{font-size:15px;color:#14161F;background:#F3F1FF;border-radius:14px;padding:12px 16px}',
    '.ug-form-note[hidden]{display:none}',
    '@media (max-width:939px){',
    '.ug-if-wide,.ug-if-megaOpen{display:none!important}',
    '.ug-if-compact{display:contents}',
    '.ug-header.menu-open .ug-if-menuOpen{display:contents}',
    compact.join('\n'),
    '}'
  ].join('\n'));
  return out.join('\n') + '\n';
}

/* ---------- SEO head ---------- */
const slash = (s) => s.replace(/https:\/\/updatesgo\.network(\/[a-z0-9\-\/]*[a-z0-9])(?=["#<\s)]|$)/gm, 'https://updatesgo.network$1/');
function metaBlocks() {
  const txt = read(path.join(SEO, 'meta-tags.html'));
  const map = {};
  txt.split(/<!--\s*/).slice(1).forEach((b) => {
    const m = /^(.*?)\s{2,}(\/\S*)\s*-->\s*([\s\S]*)$/.exec(b);
    if (m) map[m[2]] = m[3].trim();
  });
  return map;
}
const META = metaBlocks();
function schemaFor(p) {
  const s = (f) => path.join(SEO, 'schema', f);
  const files = [s('site-wide.jsonld')];
  const seg = p.path.split('/').filter(Boolean);
  if (p.path === '/') files.push(s('home-faq.jsonld'));
  else if (seg[0] === 'services' && seg[1]) files.push(s('services/' + seg[1] + '.jsonld'));
  else if (seg[0] === 'assessments') files.push(s('assessments/' + seg[1] + '.jsonld'));
  else if (p.path === '/pricing') files.push(s('pricing.jsonld'));
  else if (p.path === '/faq') files.push(s('faq.jsonld'));
  const crumb = s('breadcrumbs/' + seg.join('-') + '.jsonld');
  if (fs.existsSync(crumb)) files.push(crumb);
  const out = [];
  files.filter((f) => fs.existsSync(f)).forEach((f) => {
    // a file may hold several JSON-LD documents one after another
    const txt = slash(read(f)).replace('/[LOGO FILE].png', '/assets/logo.png').replace('/[OG IMAGE 1200x630].png', '/assets/og.png'); let depth = 0; let start = -1; let inStr = false;
    for (let i = 0; i < txt.length; i += 1) {
      const ch = txt[i];
      if (inStr) { if (ch === '\\') i += 1; else if (ch === '"') inStr = false; continue; }
      if (ch === '"') inStr = true;
      else if (ch === '{' || ch === '[') { if (depth === 0) start = i; depth += 1; }
      else if (ch === '}' || ch === ']') {
        depth -= 1;
        if (depth === 0) out.push('<script type="application/ld+json">' + JSON.stringify(JSON.parse(txt.slice(start, i + 1))).replace(/</g, '\\u003c') + '</script>');
      }
    }
  });
  return out.join('\n');
}

function page(p) {
  const body = renderComponent(p.file, {});
  let meta = META[p.path];
  if (!meta) throw new Error('No meta block for ' + p.path);
  meta = slash(meta).replace(/https:\/\/updatesgo\.network\/\[OG IMAGE 1200x630\]\.png/g, ORIGIN + '/assets/og.png');
  return [
    '<!doctype html>',
    '<html lang="en">',
    '<head>',
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    meta,
    '<meta name="theme-color" content="#FAF8F5">',
    '<link rel="icon" href="/assets/favicon.svg" type="image/svg+xml">',
    '<link rel="preconnect" href="https://fonts.googleapis.com">',
    '<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>',
    '<link rel="stylesheet" href="' + FONTS.replace(/&/g, '&amp;') + '">',
    '<link rel="stylesheet" href="/assets/site.css?v=' + ASSET_V.css + '">',
    schemaFor(p),
    '</head>',
    '<body>',
    body.trim(),
    '<script src="/assets/site.js?v=' + ASSET_V.js + '" defer></script>',
    '</body>',
    '</html>',
    ''
  ].join('\n');
}

/* ---------- post-processing ---------- */
function finish(html) {
  // services dropdown wrapper gets a hook class
  html = html.replace(/<div style="position: relative">(\s*<button type="button" class="ug-navlink" aria-expanded)/, '<div class="ug-mega" style="position: relative">$1');
  // forms: real submit buttons; site.js opens the visitor's email app with the details filled in
  html = html.replace(/<form ([\s\S]*?)<\/form>/g, (m) => m
    .replace('<form ', '<form data-mailto="support@updatesgo.com" ')
    .replace(/<button type="button" class="ug-primary/, '<button type="submit" class="ug-primary')
    .replace(/<\/form>$/, '<p class="ug-form-note" role="status" hidden>Your email app should now be open with your message ready to send. If it did not open, email support@updatesgo.com or call +1 810 584 0286.</p></form>'));
  return html;
}

module.exports = { load, renderNode };
if (require.main !== module) return;
/* ---------- run ---------- */
fs.rmSync(OUT, { recursive: true, force: true });
// Pages are rendered first (they decide which component CSS goes into site.css),
// then written once the asset versions are known.
const rendered = [];
for (const p of PAGES) {
  const html = finish(page(p));
  if (/\{\{|\.dc\.html|<sc-|<dc-import|hint-/.test(html)) throw new Error('Unrendered template syntax in ' + p.path);
  rendered.push([p, html]);
}
const order = ['Header', 'Main'].concat([...used].filter((n) => n !== 'Header' && n !== 'Main'));
const css = buildCss(order);
const js = fs.readFileSync(path.join(ROOT, 'src/site.js'));
// Content hashes in the asset URLs (site.css?v=...): browsers and the hosting CDN
// fetch a fresh copy whenever the file changes, and keep caching it when it does not.
const hash = (s) => require('crypto').createHash('sha256').update(s).digest('hex').slice(0, 10);
const versions = { css: hash(css), js: hash(js) };
for (const [p, html] of rendered) {
  const out = html.split('?v=' + ASSET_V.css).join('?v=' + versions.css).split('?v=' + ASSET_V.js).join('?v=' + versions.js);
  write(path.join(OUT, p.path === '/' ? '' : p.path, 'index.html'), out);
}
const count = rendered.length;
write(path.join(OUT, 'assets/site.css'), css);
fs.writeFileSync(path.join(OUT, 'assets/site.js'), js);
for (const f of fs.readdirSync(path.join(ROOT, 'src/static'))) fs.cpSync(path.join(ROOT, 'src/static', f), path.join(OUT, f), { recursive: true });
fs.cpSync(path.join(SRC, 'photos'), path.join(OUT, 'assets/photos'), { recursive: true });
for (const f of ['robots.txt', 'sitemap.xml', 'llms.txt', 'llms-full.txt']) write(path.join(OUT, f), slash(read(path.join(SEO, 'site-root', f))));
console.log('Built ' + count + ' pages into public/');
