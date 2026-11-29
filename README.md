# Grokking Modern System Design — Study Guide (Website)

A self-contained, offline-friendly website version of the *Grokking Modern System Design
Interview for Engineers & Managers* course. Content was extracted from the source
repository's saved lesson pages into a single `content.json` and rendered by a lightweight
static app (no build step, no external/CDN dependencies).

## Live Demo

**Deployed URL:** https://jsavinash.github.io/system-design/

The site is published automatically to GitHub Pages on every push to `main`
(see [Deployment](#deployment) below). The live site is the `site/` directory served
as-is — no build step.

## Features

- **Educative-style design** — layout and typography matched to the live Educative course:
  384px sidebar, 1024px centered content column, 64px top bar, Helvetica Neue typography,
  their exact color palette and callout styling.
- **52 chapters · 218 lessons** with a collapsible sidebar.
- **Full-text search** across every lesson (press `/` to focus).
- **Progress tracking** — mark lessons complete; saved in `localStorage`.
- **Light / dark theme** toggle (remembers your choice).
- **Responsive** layout with a slide-out sidebar on mobile.
- **Image zoom** — click any diagram to view it full-screen (like Educative's "Zoom image").
- **Math formulas** — all 359 KaTeX formulas are extracted from the
  original LaTeX source and rendered locally with a bundled KaTeX (no CDN), so equations,
  fractions, subscripts, and exponents display correctly.
- **367 diagrams** — every architecture/flow diagram is embedded in the original pages as
  inline draw.io SVG (with high-res raster fragments). These are extracted, optimized
  (~20× smaller via display-size-aware downscaling), and served locally, so all diagrams
  render offline with no external image dependency.
- **In-site cross-references** — all 288 educative "go to lesson" redirect links were
  resolved and converted into internal navigation (`#/chapter/lesson`), so clicking a
  reference (e.g. "Databases", "DNS", "CDN") jumps to that lesson inside the site instead
  of leaving for educative.io. Only genuine external references (other courses, articles,
  GitHub, engineering blogs, status pages) remain as external links.
- **Interactive quizzes** — 12 end-of-chapter quizzes (58 questions) with single- and
  multiple-choice questions, per-option explanations, live scoring, and a reset button.
- Deep-linkable lessons via URL hash (e.g. `index.html#/10/2`).
- Prev / Next navigation through all lessons in order.

## Run it

The app fetches `content.json`, so it must be served over HTTP (not opened as a `file://`).

```bash
cd site
python3 -m http.server 8000
# then open http://localhost:8000
```

Any static host works too (GitHub Pages, Netlify, Vercel, S3, etc.) — just upload the
contents of the `site/` folder.

## Deployment

This repository **is** the `site/` directory (its contents live at the repo root), so
GitHub Pages serves it directly.

- **Live URL:** https://jsavinash.github.io/system-design/
- **How it deploys:** `.github/workflows/deploy.yml` runs on every push to `main`. It uses
  `actions/configure-pages` (with `enablement: true`, so Pages is turned on automatically),
  uploads the repository root as the Pages artifact, and deploys it.
- **First-time setup:** nothing manual is required — the workflow enables Pages itself. If
  you prefer to configure it by hand: *Settings → Pages → Build and deployment → Source:
  GitHub Actions*.
- **Local preview** of the exact deployed output:
  ```bash
  cd site
  python3 -m http.server 8000
  # open http://localhost:8000
  ```

## Files

| File           | Purpose                                                    |
|----------------|------------------------------------------------------------|
| `index.html`   | App shell / layout                                         |
| `styles.css`   | All styling (light + dark themes, responsive)              |
| `app.js`       | Rendering, routing, search, progress, theme                |
| `content.json` | Extracted lesson content (chapters → lessons → blocks)     |
| `assets/img/`  | Extracted, optimized SVG diagrams                          |
| `assets/katex/`| Bundled KaTeX (CSS, JS, fonts) for formula rendering        |
| `.github/workflows/deploy.yml` | GitHub Pages deploy workflow (auto-enables Pages) |

## Regenerating content

`content.json` is produced by `../repo/extract.py`, which parses the saved HTML lesson
pages (BeautifulSoup) into structured blocks (headings, paragraphs, lists, tables, code,
quotes) and extracts embedded SVG diagrams via `../repo/extract_images.py` (saved to
`assets/img/`). `../repo/rewrite_links.py` then resolves every educative cross-reference
redirect (HTTP 308 → target lesson slug) and rewrites it to an internal `#/ci/li` link.
Re-run both from the `repo/` directory after updating the source HTML:

```bash
cd repo && python3 extract.py && python3 rewrite_links.py
```

> Note: The original archive's article diagrams were lazy-loaded by JavaScript and were
> not captured in the saved HTML, so the study material is text-first (headings, prose,
> lists, tables, code, and callouts are all preserved).