# GISpatial Stratic – Website

Pages: `index.html` (Home), `services.html`, `portfolio.html`, `learn-gis.html`, `contact.html`

## Logos used
| Where | File |
|---|---|
| Browser tab icon (favicon) | `assets/img/logo/favicon.ico`, `favicon-16/32.png` |
| iPhone / Android home-screen icon | `apple-touch-icon.png`, `icon-192.png`, `icon-512.png` |
| Header – laptop & tablet | `logo-horizontal.png` (landscape logo) |
| Header – mobile phone | `logo-icon.png` + name in text |
| Footer (dark) – laptop & tablet | `logo-horizontal-dark.png` |
| Footer (dark) – mobile phone | `logo-icon-dark.png` |
| "Why GISpatial Stratic" box | `logo-stacked.png` |
| Link preview (WhatsApp/Facebook share) | `assets/img/og-image.jpg` |

## Interactive GIS features
| Page | Feature |
|---|---|
| All pages | Animated topographic contour lines in the header (they bulge where the mouse is), scroll animations, progress bar |
| Home | Rotating 3D globe with a Sentinel-2 style satellite orbit and project pins; **Explore the project globe** opens a full-screen globe |
| Home | Live 3D terrain map (click for elevation, slope, aspect, weather) and links to the 3D Maps page |
| 3D Maps (`maps.html`) | 3D terrain explorer, 3D city buildings (OpenStreetMap), live USGS earthquake globe, NASA satellite viewer (true colour, NDVI, land surface temperature, night lights) |
| Services | "Every map is a stack of layers" 3D layer demo |
| Portfolio | Interactive map of project locations |
| Learn GIS | Map projection lab (Mercator, Equal Earth, Orthographic…) with Tissot's circles |
| Contact | Location map of Salzburg |

**Add a place to the globe and maps:** open `assets/js/gis.js` and add an entry to the
`GIS_PLACES` list at the top (name, latitude, longitude, short text).

The libraries (d3, topojson, Leaflet, MapLibre GL) and the world outline data are stored in `assets/vendor/`,
so the site does not depend on outside script servers. Map data loads live from free public services:
EOX Sentinel-2 cloudless (satellite basemap, CC-BY 4.0), OpenFreeMap (OpenStreetMap), EOX Maps (terrain-light, OSM, label overlay), OpenTopoMap,
AWS Terrain Tiles, NASA GIBS, USGS earthquake feeds, Open-Meteo (weather & elevation) and Nominatim (place names).
None of them needs an API key or account.

The home-page globe, the project globe and the projection lab use NASA's Blue Marble image
(`assets/img/earth/blue-marble-2048.jpg`, public domain), stored in the site itself.

**Look & feel:** colours come from the logo (set at the top of `assets/css/style.css`).
**3D landmarks:** simplified models of famous buildings are defined in `assets/js/landmarks.js` (add more there);
clicking one shows its real photo and summary from Wikipedia. The 3D maps have a place search (OpenStreetMap Nominatim) and the city map has a road trip: a car drives the real road route (OSRM) in 15–30 seconds.
3D place lists are at the top of each map section in `assets/js/maps3d.js`.

## SEO
- Website address used in canonical links, sitemap and structured data: `https://luqman439.github.io/Website/`.
  If you move to your own domain, Find & Replace that address in all `.html` files, `sitemap.xml` and `robots.txt`.
- Structured data (schema.org): ProfessionalService + WebSite (home), FAQPage + service catalogue (services),
  breadcrumbs on every inner page.

## Add a new project map
1. Save two copies of the map in `assets/img/projects/`:
   `my-map.jpg` (about 2000 px wide) and `my-map-thumb.jpg` (about 900 px wide).
2. Open `portfolio.html`, copy one `<article class="map-card" ...> ... </article>` block,
   paste it, and change the image names, title, description and bullet points.
   For several images in one project, list them in `data-gallery` separated by `|`.

## Publish free on GitHub Pages
**This repository:** Settings → Pages → Source "Deploy from a branch", Branch `main` / root → Save.
The site will be at https://luqman439.github.io/Website/

Or, for a new account:
1. Create a free account at github.com with the username **gispatialstratic**
   (your site will then be `https://gispatialstratic.github.io`).
2. Create a new **public** repository named exactly **gispatialstratic.github.io**.
3. Click **Add file → Upload files**, drag in ALL files and folders from this zip
   (index.html must be at the top level, not inside another folder), then **Commit**.
4. **Settings → Pages**: Source = "Deploy from a branch", Branch = `main` / root → Save.
5. Wait 1–3 minutes and open https://gispatialstratic.github.io

If you use a different username, replace `https://gispatialstratic.github.io`
in all `.html` files, `sitemap.xml` and `robots.txt` (Find & Replace).

## Get it on Google (free)
1. https://search.google.com/search-console → Add property → URL prefix → your site URL.
2. Verify with the HTML tag method (paste the meta tag into the `<head>` of index.html).
3. Sitemaps → submit `sitemap.xml`.
4. Put the website link in your Instagram bio, WhatsApp Business profile, LinkedIn etc.

## Contact details
WhatsApp, email and Instagram are set once in `CONTACT` at the top of `assets/js/main.js`.
WhatsApp buttons use the official link https://wa.me/491623360433 — it opens the
WhatsApp app on phones and WhatsApp Web/Desktop on computers, with a message pre-filled.

## Check before publishing
Course durations, the certificate, and "reply within 24 hours" are example text —
edit them in the HTML so they match what you really offer.
