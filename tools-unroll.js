// Expands photo card loops into plain markup so the design canvas can embed the photos.
const fs = require('fs'); const path = require('path');
const { load, renderNode } = require('./build.js');
const jobs = { Main: ['checks', 'industries', 'guides'], Industries: ['items'] };
for (const [name, lists] of Object.entries(jobs)) {
  const c = load(name); const vals = new c.Component({}).renderVals();
  const found = [];
  (function walk(nodes) { for (const n of nodes) { if (n.name === 'sc-for' && lists.some((l) => new RegExp('\\{\\{\\s*' + l + '\\s*\\}\\}').test(n.attribs.list))) found.push(n); else if (n.children) walk(n.children); } })(c.dom.children);
  let body = c.body;
  found.sort((a, b) => b.startIndex - a.startIndex).forEach((n) => { body = body.slice(0, n.startIndex) + renderNode(n, vals, { name, raw: true }) + body.slice(n.endIndex + 1); });
  const file = path.join(__dirname, 'design', name + '.dc.html');
  fs.writeFileSync(file, c.raw.replace(c.body, () => body));
  console.log(name, found.length);
}
