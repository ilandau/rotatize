# A Complex Eigenvector Is an Ellipse: From Rotation to Amplification

Interactive companion to the note.

A static website, in its two-part version (one flow field, with an optional trajectory). There is nothing to install or build: open `index.html` in a browser.

- `index.html` holds the text, `style.css` the look (the paper's colors are the variables at the top).
- `js/math.js` holds the linear algebra, `js/plane.js` the drawing, `js/app.js` the controls and the state.
- `fonts/` holds Latin Modern Roman (GUST Font License, http://tug.org/fonts/licenses/GUST-FONT-LICENSE.txt).
- `vendor/katex/` holds KaTeX 0.16.22 (MIT License), which sets the formulas.
- `.nojekyll` tells GitHub Pages to serve the files as they are.

To publish: put these files at the top level of a repository, then choose Settings, Pages,
"Deploy from a branch", `main`, `/ (root)`.
