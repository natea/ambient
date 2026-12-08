// Publishes pilot-page/dist/index.html to Open Artifacts as a private page with a data store.
// The first run creates the page (and the "Ambient pilot" folder); later runs add a version at the same URL.
// It never changes visibility or sharing.
import { oaClient } from "../src/oa.ts";
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const META = new URL("./artifact.json", import.meta.url);
const FILE = new URL("./dist/index.html", import.meta.url);
const saved = existsSync(META) ? JSON.parse(readFileSync(META, "utf8")) : {};
const oa = await oaClient();
try {
  let folderId = saved.folderId;
  if (!saved.id && !folderId) {
    const f = await oa.call("create_folder", { name: "Ambient pilot" }).catch((e) => { console.warn(String(e.message)); return null; });
    folderId = f?.folder?.id ?? f?.id;
  }
  const up = await oa.call("create_upload", { path: "index.html", contentType: "text/html", ...(saved.id ? { artifactId: saved.id } : {}) });
  const put = await fetch(up.url, { method: "PUT", body: Bun.file(FILE), headers: { "content-type": "text/html" } });
  if (put.status !== 204 && !put.ok) throw new Error(`upload failed: HTTP ${put.status}`);
  const r = await oa.call("publish_artifact", {
    id: up.artifactId, entry: "index.html", files: { "index.html": { uploadId: up.uploadId } },
    ...(saved.id ? { message: process.argv[2] ?? "Update" } : {
      title: "Ambient pilot", folderId, visibility: "private", capabilities: { db: true, viewer: true },
      description: "Shared items for the four-person ambient discovery pilot, plus the manual prompt.",
      message: "First version",
    }),
  });
  writeFileSync(META, JSON.stringify({ id: r.id ?? up.artifactId, folderId, url: r.url ?? r.viewUrl }, null, 2) + "\n");
  console.log(JSON.stringify({ id: r.id, version: r.version, url: r.url ?? r.viewUrl, visibility: r.visibility }, null, 2));
} finally { await oa.close(); }
