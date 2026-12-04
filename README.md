# updatesgo.network

Static website for UPDATESGO Network (a service of UPDATESGO LLC). Plain HTML, CSS and JavaScript, no framework and no server-side code.

## Deploy

Upload the contents of `public/` to the web root of updatesgo.network (for example `public_html/`):

    rsync -avz --delete public/ USER@HOST:/path/to/public_html/

Any static host works (Apache, Nginx, LiteSpeed). Pages are folders with an `index.html`, so URLs look like `/services/hipaa/`.

## Layout

- `public/` : the built site. This is what gets deployed.
- `design/` : page templates exported from the design canvas (`*.dc.html`). Edit copy here.
- `src/site.js` : scroll effects, menus, filters, contact form behaviour.
- `src/static/` : files copied as-is (favicon, share image).
- `seo/` : meta tags, JSON-LD schema, robots.txt, sitemap.xml, llms.txt, llms-full.txt.
- `build.js` : turns `design/` + `seo/` into `public/`.

## Rebuild

    npm install
    npm run build

## Before going live

- Replace every `[PLACEHOLDER]` in square brackets (hours, state of registration, founding year, reviews, social links). Find them with `grep -rno "\[[A-Z][^]]*\]" public --include=*.html`.
- The contact forms open the visitor's email app addressed to support@updatesgo.com. To have the site send messages itself, add a form backend (a PHP mail script or a form service) and point the forms at it.

## Photos

Photos load from the Unsplash image CDN (images.unsplash.com) and are free to use under the Unsplash License. To swap one, change its URL in `design/*.dc.html` and rebuild.
