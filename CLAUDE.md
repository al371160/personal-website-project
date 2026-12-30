# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm start        # dev server at localhost:3000
npm run build    # production build
npm test         # run tests (interactive watch mode)
npm test -- --watchAll=false  # run tests once (CI mode)
```

## Architecture

This is a **Create React App** personal portfolio site (React 19, react-router-dom v7). It's a two-page SPA with a custom loading transition system.

### Routing

- `/` → `src/pages/Tree.js` — the home page: `src/components/SentenceTree.js` (a toggle turns it between growing right and growing down; phones start growing down), a sentence about Alex written along the branches of a spring-simulated tree (`treePhysics.js`); the branches are in `src/data/sentence.js`. The old pool home page is still in `src/pages/Home.js`, unrouted
- `/water` → `src/pages/Water.js` — opened by the "water" icon on the tree ("Alex is happiest near or in water"; its moving light is `WaterIcon.js`): a full-screen river, `src/components/water/`. `WaterScene.js` has the camera, pointer and the `PAPERS` list (which project is which origami shape and colour); `surface.js` the GPU ripples, the current (`FLOW`, left to right), light on the bed, and what the surface reflects: a fixed wooded bank under slowly moving clouds, whose shadows cross now and then (`CLOUDS`); `stones.js` the river bed, a flat sheet whose colour and normal maps are baked once on load from scattered 3D stones; `origami.js` the folded shapes, each one joined sheet. three.js is lazy-loaded with it. Papers can be dragged (they swing round behind the pointer); only clicks and drags make ripples, over a gentle movement of the water itself (`SWELL` in `surface.js`); `SPREAD` is how sparse the papers are. On touch, the first tap on a paper shows its card and the second opens it
- `/projects` → `src/pages/Projects.js` — the main projects on one page, in sections (`projectSections()` in `projects.js`), listed in a sticky sidebar that follows the scroll (`SectionLinks.js`). Coming back from a project returns to the same place. `/case-studies`, `/explorations` and `/graphics` redirect to its sections. The tree has a white pill to it
- `/more-work` → `src/pages/MoreWork.js` — the projects that aren't on the Projects page (`moreWorkProjects()`), then the pieces in the Notion database (`/api/playground`, needs `npm run server` locally), which open in a `Lightbox`; pictures only, titles on hover (always shown on touch)
- `/about` → `src/pages/About.js` — a short bio
- `/playground` → `src/pages/Playground.js` — a turning sphere of pictures, opened by "riding a carousel" on the tree (`CarouselIcon.js`)
- `/work/:slug` → `src/pages/Detail.js` — individual project detail page

- `/disney`, `/hellorobo` → `src/pages/Collection.js` — unlisted galleries, each curated for a job application (`COLLECTIONS.disney`, `COLLECTIONS.hellorobo` in `projects.js`; `notes` adds a line under each card; `theme` sets `data-theme` on `<html>` while the page is open, styled at the end of `App.css`; `keyboard` turns its links into the keys of a 3D keyboard, `KeyboardLinks.js`; there, `copy` on a link copies that text and ejects a "copied!" sheet of paper, and `smile` makes the eyes smile on hover)

### Data

All project content lives in **`src/data/projects.js`** as a plain JS array. Each project has:
- `slug` — URL identifier
- `thumbnail` — media object (`{type, src}`) shown on the Home gallery card
- `hero` — media object shown full-width at the top of the Detail page
- `meta` — `{role, roleDescription?, collaborators, duration, tools}`
- `content` — array of content blocks rendered sequentially on the Detail page:
  - Media: `{type: "image"|"video"|"photo", src, caption?}` — image/video with optional caption below
  - Text: `{type: "text", title?, body}` — sans-serif prose section (distinct from captions); `body` is a string or paragraph array
  - Gallery: `{type: "gallery", columns?: 1|2|3, items: [{type, src, caption?}]}` — grid of media with optional per-item captions

  - Compare: `{type: "compare", before, after, beforeCaption?, afterCaption?}` — before/after images with a draggable vertical bar (`CompareSlider.js`); the frame takes the shorter image's shape and crops the other to its top

A `hero` can be a live demo: `{type: "embed", src, title, poster}`, an iframe (`EmbedFrame.js`). Until it is clicked, the cursor over it is a "Click to focus" pill; full screen and exit are at its bottom left. The Penn Clubs demo, the Penn Labs hero, is built output in `public/embeds/penn-clubs`; its source and build steps are in `embeds/penn-clubs/README.md`.

`sectionLinks: true` on a project lists its titled text blocks as links under the title (`SectionLinks.js`).

All assets are hosted on Cloudinary (`dak0zi45d`).

### Loading System

`App.js` wraps routes in a `PageLoader` overlay + `AppContent` component. On every route change:
1. `loading` state is set to `true` — shows the SVG loader overlay and hides the app (`.app-loading` = opacity 0)
2. Each page calls `onReady()` when its content is ready (Home calls immediately; Detail waits for the hero image/video to load)
3. `onReady()` sets `loading` to `false` — hides the loader and fades the app in (`.app-ready` = opacity 1)

### Styling

Plain CSS in two files — `src/index.css` (global/loader styles) and `src/App.css` (component/layout styles). No CSS modules or CSS-in-JS. The site uses a dark theme (`#0e0e0e` background, `#ffffff` text) with monospace as the base font family, and sans-serif for body copy.
