// Produce one self-contained document for a browser without a server.
// The Pages build keeps its separate, cacheable modules.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { build } from "vite";

process.chdir(fileURLToPath(new URL("..", import.meta.url)));
const embed = async (path, type) => "data:" + type + ";base64," + (await readFile(path)).toString("base64");
const icon = await embed("public/icon.svg", "image/svg+xml");
const font = await embed("public/fonts/space-grotesk.woff2", "font/woff2");
const result = await build({
  base: "./",
  define: { "import.meta.env.VITE_GAME_ICON": JSON.stringify(icon) },
  build: {
    write: false,
    assetsInlineLimit: Infinity,
    copyPublicDir: false,
    cssCodeSplit: false,
    modulePreload: false,
    rolldownOptions: { output: { codeSplitting: false } },
  },
});
const files = result.output;
const scripts = files.filter(item => item.type === "chunk");
const styles = files.filter(item => item.fileName.endsWith(".css"));
const document = files.find(item => item.fileName === "index.html");
if (scripts.length !== 1 || styles.length !== 1 || !document) {
  throw new Error("The offline build requires one entry script, stylesheet and document.");
}

// Use replacement functions so that sequences like $& in bundled code
// are preserved literally. Escape script terminators for the HTML parser.
const js = scripts[0].code.replace(/<\/script/gi, "<\\/script");
const css = String(styles[0].source).replace(/url\(["']?(?:\.{0,2}\/)?fonts\/space-grotesk\.woff2["']?\)/g, () => 'url("' + font + '")');
const html = String(document.source)
  .replace(/<link [^>]*rel="preload"[^>]*>/g, "")
  .replace(/href="(?:\.\/)?icon\.svg"/, () => 'href="' + icon + '"')
  .replace(/<link [^>]*rel="stylesheet"[^>]*>/, () => "<style>" + css + "</style>")
  .replace(/<script [^>]*src="[^"]+"[^>]*><\/script>/, () => '<script type="module">' + js + "</script>");
if (!html.includes(js) || !html.includes(css) || !css.includes(font) || !js.includes(icon)
  || /<(link|script) [^>]*(?:src|href)="(?!data:)/.test(html.slice(0, html.indexOf("<script")))) {
  throw new Error("Offline asset inlining failed. Check Vite's generated markup.");
}

const licenses = await Promise.all([
  "public/fonts/Space-Grotesk-OFL.txt", "node_modules/three/LICENSE", "node_modules/katex/LICENSE",
  "node_modules/react/LICENSE", "node_modules/react-dom/LICENSE", "node_modules/scheduler/LICENSE",
].map(async file => file + "\n" + await readFile(file, "utf8")));
const credits = licenses.join("\n\n").replaceAll("&", "&amp;").replaceAll("<", "&lt;");
const output = "../offline/Qubit-Golf.html";
await mkdir("../offline", { recursive: true });
await writeFile(output, html.replace("</body>", () => '<template id="third-party-notices"><pre>' + credits + "</pre></template>\n</body>"));
console.log("Ready to open offline in a browser at offline/Qubit-Golf.html");
