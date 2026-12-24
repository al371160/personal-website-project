// Bundles the real Penn Clubs admin UI into a static page this site can iframe.
//
//   node embeds/penn-clubs/build.mjs [path to penn-clubs/frontend] [output dir]
//
// The checkout must have its node_modules installed and be on the branch to show.
// Next.js, the network, analytics and error reporting are replaced by ./shims.
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const site = path.resolve(here, "../..");
const app = path.resolve(process.argv[2] || path.join(site, "../penn-clubs-master/frontend"));
const out = path.resolve(process.argv[3] || path.join(site, "public/embeds/penn-clubs"));

const require = createRequire(path.join(app, "package.json"));
const esbuild = require("esbuild");
const { transform } = require("@svgr/core");

const shim = (name) => path.join(here, "shims", name);
const SHIMS = {
  "next/router": shim("router.ts"),
  "next/navigation": shim("router.ts"),
  "next/link": shim("link.tsx"),
  "next/head": shim("empty.ts"),
  "next/script": shim("empty.ts"),
  "next/config": shim("config.ts"),
  "isomorphic-unfetch": shim("api.ts"),
  "react-ga": shim("noop.ts"),
  "@sentry/browser": shim("noop.ts"),
  "@sentry/node": shim("noop.ts"),
};

const pennClubs = {
  name: "penn-clubs",
  setup(build) {
    const resolveFrom = (dir, args) =>
      build.resolve(dir, { resolveDir: app, kind: args.kind, pluginData: "resolved" });

    build.onResolve({ filter: /.*/ }, (args) => {
      if (args.pluginData === "resolved") return undefined;
      if (SHIMS[args.path]) return { path: SHIMS[args.path] };
      if (args.path === "virtual:icons") return { path: "icons", namespace: "icons" };
      if (args.path.startsWith("~/")) return resolveFrom(`./${args.path.slice(2)}`, args);
      // Penn Clubs sets baseUrl, so "utils" and "components/X" mean its own files
      if (/^(components|pages|constants|utils|renderPage|types)(\/|$)/.test(args.path)) {
        return resolveFrom(`./${args.path}`, args);
      }
      // shims and the entry live outside the checkout, so borrow its packages
      if (args.importer.startsWith(here) && !/^[./]/.test(args.path)) {
        return resolveFrom(args.path, args);
      }
      return undefined;
    });

    build.onLoad({ filter: /components\/common\/Icon\.tsx$/ }, (args) => ({
      contents: fs
        .readFileSync(args.path, "utf8")
        .replace(/const reqSvgs = require\.context\([^\n]*\)/, "import reqSvgs from 'virtual:icons'"),
      loader: "tsx",
      resolveDir: path.dirname(args.path),
    }));

    // the page is served from a subfolder, so "/static/..." becomes relative
    build.onLoad({ filter: /(utils\/branding|frontend\/utils|common\/EmptyState)\.tsx$/ }, (args) => ({
      contents: fs.readFileSync(args.path, "utf8").replace(/(['"`])\/static\//g, "$1./static/"),
      loader: "tsx",
      resolveDir: path.dirname(args.path),
    }));

    build.onLoad({ filter: /.*/, namespace: "icons" }, async () => {
      const dir = path.join(app, "public/static/img/icons");
      const files = fs.readdirSync(dir).filter((file) => file.endsWith(".svg"));
      const parts = await Promise.all(
        files.map(async (file, i) => {
          const code = await transform(
            fs.readFileSync(path.join(dir, file), "utf8"),
            { plugins: [require("@svgr/plugin-svgo"), require("@svgr/plugin-jsx")] },
            { componentName: `Icon${i}` }
          );
          return code
            .replace(/import \* as React from "react";/, "")
            .replace(/export default \w+;/, `icons["./${file}"] = { default: Icon${i} };`);
        })
      );
      return {
        contents: `const icons = {};\n${parts.join("\n")}\nexport default (name) => icons[name];`,
        loader: "jsx",
        resolveDir: app,
      };
    });
  },
};

fs.rmSync(path.join(out, "assets"), { recursive: true, force: true });
fs.mkdirSync(path.join(out, "static/img"), { recursive: true });

await esbuild.build({
  entryPoints: { app: path.join(here, "entry.tsx") },
  outdir: path.join(out, "assets"),
  bundle: true,
  minify: true,
  format: "iife",
  target: "es2020",
  jsx: "automatic",
  jsxImportSource: "@emotion/react",
  tsconfig: path.join(here, "tsconfig.json"),
  loader: { ".js": "jsx", ".svg": "dataurl", ".png": "file" },
  define: {
    "process.env.NODE_ENV": '"production"',
    "process.env.NEXT_PUBLIC_SITE_NAME": '"clubs"',
    "process.browser": "true",
    "process.env": "{}",
    global: "window",
  },
  legalComments: "linked",
  plugins: [pennClubs],
  logLevel: "info",
});

for (const file of ["react-draft-wysiwyg.css", "react-datepicker.css"]) {
  fs.copyFileSync(path.join(app, "public/static/css", file), path.join(out, "assets", file));
}
for (const file of ["peoplelogo.png", "hatlogo.png"]) {
  fs.copyFileSync(path.join(app, "public/static/img", file), path.join(out, "static/img", file));
}
fs.copyFileSync(path.join(here, "index.html"), path.join(out, "index.html"));
