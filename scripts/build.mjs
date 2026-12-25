import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import esbuild from "esbuild";

const require = createRequire(import.meta.url);
const root = process.cwd();

// Read official `aarecords` npm package directly via Node fs to bypass Windows esbuild Access Denied quirks on O:\
const aarPkgDir = path.join(root, "node_modules", "aarecords");
const aarEntry = path.join(aarPkgDir, "dist", "index.js");

const aarPlugin = {
  name: "read-aarecords-via-node",
  setup(build) {
    build.onResolve({ filter: /^aarecords$/ }, () => ({
      path: aarEntry,
      namespace: "aar-node-fs",
    }));
    build.onLoad({ filter: /.*/, namespace: "aar-node-fs" }, (args) => ({
      contents: fs.readFileSync(args.path, "utf8"),
      loader: "js",
      resolveDir: path.dirname(args.path),
    }));
  },
};

fs.mkdirSync(path.join(root, "dist"), { recursive: true });

const result = await esbuild.build({
  entryPoints: [path.join(root, "src", "plugin.ts")],
  bundle: true,
  write: false,
  platform: "neutral",
  target: "es2016",
  format: "iife",
  globalName: "__AAR_PLUGIN__",
  plugins: [aarPlugin],
  logLevel: "info",
});

// Seanime serializes the $ui.register(...) callback and executes it inside a separate
// isolated Goja UI VM pool. Wrapping the entire bundle (including the official `aarecords`
// SDK and all helpers/constants) inside that callback guarantees zero ReferenceErrors.
const bundleJs = result.outputFiles[0].text;
const wrapped = `function init() {\n  $ui.register(function (ctx) {\n${bundleJs}\n    return __AAR_PLUGIN__.registerUI(ctx);\n  });\n}\n`;
const outPath = path.join(root, "dist", "plugin.js");
fs.writeFileSync(outPath, wrapped, "utf8");
console.log(`Built Goja-isolated bundle: ${outPath} (${(Buffer.byteLength(wrapped, "utf8") / 1024).toFixed(1)}kb)`);
