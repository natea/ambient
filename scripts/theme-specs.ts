// Restyle the page Spek generates so it matches the landing page.
// Usage: bun scripts/theme-specs.ts _site/specs/index.html
//
// Spek has no theme option, so this injects a style block (our colors and
// display font) and swaps the "spek" wordmark in the header for an
// "ambient." wordmark that links back to the landing page.
// It fails loudly if Spek's markup changes, so a Spek bump can't silently
// ship the wrong brand.

const file = process.argv[2];
if (!file) {
  console.error("usage: bun scripts/theme-specs.ts <spek html file>");
  process.exit(2);
}

let html = await Bun.file(file).text();

// Header: [logo svg, "spek"] becomes a single linked wordmark.
const wordmark =
  /(\w+)\.jsxs\("svg",\{className:"w-6 h-6",viewBox:"0 0 32 32",fill:"none",children:\[[\s\S]{0,900}?opacity:"0\.7"\}\)\]\}\),"spek"\]/;
const match = html.match(wordmark);
if (!match) {
  console.error("theme-specs: could not find the spek wordmark. Did the Spek version change?");
  process.exit(1);
}
const jsx = match[1];
html = html.replace(
  wordmark,
  `${jsx}.jsx("a",{href:"../",className:"ambient-wordmark","aria-label":"ambient home",children:"ambient"})]`,
);

const style = `<style id="ambient-theme">
@font-face {
  font-family: "Bricolage Grotesque";
  src: url("../fonts/bricolage-grotesque-latin.woff2") format("woff2");
  font-weight: 400 800;
  font-display: swap;
}
html:root, html[data-theme=dark] {
  --color-bg-primary: #0e1412;
  --color-bg-secondary: #161e1b;
  --color-bg-tertiary: #1d2723;
  --color-border: #2a3531;
  --color-text-primary: #e9efec;
  --color-text-secondary: #b3c0bb;
  --color-text-muted: #8c9a95;
  --color-accent: #7fdcc4;
  --color-accent-hover: #9de6cd;
}
html[data-theme=light] {
  --color-bg-primary: #f3f4f1;
  --color-bg-secondary: #ffffff;
  --color-bg-tertiary: #e7eae4;
  --color-border: #dcdfd9;
  --color-text-primary: #1b2230;
  --color-text-secondary: #535b66;
  --color-text-muted: #5f6873;
  --color-accent: #0b6656;
  --color-accent-hover: #0f5c52;
}
.ambient-wordmark {
  font-family: "Bricolage Grotesque", ui-sans-serif, system-ui, sans-serif;
  font-weight: 700;
  font-size: 1.35rem;
  letter-spacing: -.03em;
  color: var(--color-text-primary);
  text-decoration: none;
}
.ambient-wordmark::after { content: "."; color: #12806d; }
html[data-theme=dark] .ambient-wordmark::after { color: #3fc4a4; }
h1, h2 { font-family: "Bricolage Grotesque", ui-sans-serif, system-ui, sans-serif; letter-spacing: -.02em; }
::selection { background: #c8f0de; color: #0a2f29; }
</style>`;

if (!html.includes("</head>")) {
  console.error("theme-specs: no </head> in the page.");
  process.exit(1);
}
html = html.replace("</head>", `${style}\n</head>`);

await Bun.write(file, html);
console.log(`theme-specs: restyled ${file}`);
