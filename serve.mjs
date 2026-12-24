// Minimal static server for local testing. Sends CORS headers on the public
// agent artifacts so peer agent sites can fetch them cross-origin, per spec.
// Usage: node serve.mjs [port]
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL(".", import.meta.url));
const port = Number(process.argv[2] || 8080);
const types = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".json": "application/json", ".md": "text/markdown" };
const publicArtifacts = new Set(["/agent-manifest.json", "/fitcoach.network.json", "/links.json", "/actions.json", "/.well-known/nsdeploy.json"]);

createServer(async (req, res) => {
  try {
    let path = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
    if (path === "/") path = "/index.html";
    const file = join(root, normalize(path).replace(/^(\.\.[/\\])+/, ""));
    const body = await readFile(file);
    const headers = { "Content-Type": types[extname(file)] || "application/octet-stream" };
    if (publicArtifacts.has(path)) headers["Access-Control-Allow-Origin"] = "*";
    res.writeHead(200, headers);
    res.end(body);
  } catch {
    res.writeHead(404, { "Content-Type": "text/plain" });
    res.end("not found");
  }
}).listen(port, "127.0.0.1", () => console.log(`Fitness Desk at http://127.0.0.1:${port}/`));
