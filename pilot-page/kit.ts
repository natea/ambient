// Renders the session kit section of the pilot page from ambient's private session folder.
// The kit's brief and ideas come from a private call, so they are read at build time and never
// committed. The run-of-show and the consent note are generic and live in prompts/.

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { categories, runOfShow, type Brief, type IdeaSet } from "../src/session.ts";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export interface KitFiles { brief?: Brief; ideas?: IdeaSet }

export function loadKit(dir: string): KitFiles {
  const j = (f: string) => (existsSync(join(dir, f)) ? JSON.parse(readFileSync(join(dir, f), "utf8")) : undefined);
  return { brief: j("brief.json"), ideas: j("ideas.json") };
}

function briefHtml(b: Brief): string {
  const src = new Map(b.sources.map((s) => [s.id, s]));
  const cite = (c: string) => {
    const [id, at] = c.split("@");
    const s = src.get(id!);
    if (!s) return esc(c);
    const label = at ? `call ${at.slice(0, 5)}` : s.label.replace(/^fractal\.boston:\s*/i, "");
    return s.url ? `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(label)}</a>` : esc(label);
  };
  return b.sections.map((s) => `<h4>${esc(s.heading)}</h4><ul>` +
    s.points.map((p) => `<li>${esc(p.text)} <span class="meta">(${p.cites.map(cite).join(", ")})</span></li>`).join("") + "</ul>").join("");
}

function ideasHtml(set: IdeaSet): string {
  let n = 0;
  return categories().categories.map((c) => {
    const mine = set.ideas.filter((i) => i.category === c.id);
    return `<h4>${esc(c.name)}</h4><ol class="ideas">` + mine.map((i) => { n++; return `<li value="${n}"><span class="lvl lvl-${esc(i.level)}">${esc(i.level)}</span> ${esc(i.text)}</li>`; }).join("") + "</ol>";
  }).join("");
}

function runHtml(): string {
  const r = runOfShow();
  let t = 0;
  return `<p class="meta">${r.segments.reduce((n, s) => n + s.minutes, 0)} minutes (${esc(r.version)})</p>` + r.segments.map((s) => {
    const start = t; t += s.minutes;
    return `<div class="seg"><div class="segh"><strong>${esc(s.title)}</strong> <span class="meta">${start} to ${t} min</span></div>` +
      `<p>${esc(s.purpose)}</p>` + (s.read_aloud ? `<blockquote>${esc(s.read_aloud)}</blockquote>` : "") +
      `<ul>${s.prompts.map((p) => `<li>${esc(p)}</li>`).join("")}</ul></div>`;
  }).join("");
}

/** The whole kit section. Parts that aren't ready yet say so. */
export function kitSection(k: KitFiles): string {
  const versions = k.ideas ? `${k.ideas.prompt_version} / ${k.ideas.categories_version}` : "no ideas yet";
  return `<section id="kit" data-versions="${esc(versions)}">
  <h2>Session kit for Tuesday</h2>
  <div class="card">
    <strong>Before we start.</strong> This hour is play, not planning. Nobody is asked to propose a project, commit to anything, or agree. We record only if all four of us say yes at the start. Afterwards, anyone can ask Nate to take out any part of what they said, and it is removed before the AI looks at the transcript. The analysis is posted here, for the four of us only.
  </div>
  <details open><summary>Run-of-show</summary>${runHtml()}</details>
  <details><summary>The 50 ideas${k.ideas ? ` <span class="meta">(${esc(versions)})</span>` : ""}</summary>${k.ideas ? `<p class="meta">Ten categories, each from obvious to absurd. Mark two you'd build on and one you'd reject.</p>${ideasHtml(k.ideas)}` : '<p class="empty">Not ready yet.</p>'}</details>
  <details><summary>About Fractal Boston: the brief behind the ideas</summary>${k.brief ? `<p class="meta">From fractal.boston and our 2026-12-08 call. Each point says where it came from.</p>${briefHtml(k.brief)}` : '<p class="empty">Not ready yet.</p>'}</details>
  <div class="card">
    <h3>Rate the session (at the end)</h3>
    <form id="rate">
      <div class="grid3">
        <div><label for="r-enjoy">Enjoyable</label><select id="r-enjoy" required><option value="">1 to 5</option><option>1</option><option>2</option><option>3</option><option>4</option><option>5</option></select></div>
        <div><label for="r-safe">Felt safe</label><select id="r-safe" required><option value="">1 to 5</option><option>1</option><option>2</option><option>3</option><option>4</option><option>5</option></select></div>
        <div><label for="r-again">Worth repeating</label><select id="r-again" required><option value="">1 to 5</option><option>1</option><option>2</option><option>3</option><option>4</option><option>5</option></select></div>
      </div>
      <label for="r-note">Anything else (optional)</label>
      <textarea id="r-note" maxlength="600" rows="2"></textarea>
      <p><button class="primary" type="submit">Save my rating</button> <span id="rated" class="status"></span></p>
    </form>
    <div id="ratings"></div>
  </div>
</section>`;
}
