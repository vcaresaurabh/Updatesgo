# updatesgo.network

Static website for UPDATESGO Network (a service of UPDATESGO LLC). Plain HTML, CSS and JavaScript, no framework and no server-side code.

## Deploy

The live site is on Hostinger, deployed with hPanel's Git option from the `main` branch. Hostinger clones the whole repository into `public_html`, and the root `.htaccess` makes `public/` act as the web root:

- Every request is served from `public/`. Nothing else in the repository (`.git`, `design/`, `seo/`, `src/`, build scripts) can be fetched.
- `http://` and `www.` redirect to `https://updatesgo.network`. hPanel's "Force HTTPS" toggle (on by default once SSL is installed) can stay on: it redirects before these rules and does not edit `.htaccess`.
- `site.css` and `site.js` links carry a content hash (`?v=...`) added by `build.js`, so each change reaches visitors past Hostinger's CDN cache. If you replace a photo under the same file name, flush the CDN cache in hPanel (Performance > CDN).
- `/.well-known/` is exempt from all rules, so Let's Encrypt can issue and renew the SSL certificate.

To publish a change: run `npm run build`, commit `public/` together with your edits, push to `main`, then click Deploy in hPanel (or turn on auto-deployment there).

First-time setup: `public_html` must be empty before the first Git deploy.

Other hosts: upload the contents of `public/` to the web root instead (for example `rsync -avz public/ USER@HOST:/path/to/public_html/`). Pages are folders with an `index.html`, so URLs look like `/services/hipaa/`.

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

Photos are in `design/photos/` (copied to `public/assets/photos/`). They are free stock photos from Unsplash, used under the Unsplash License.
