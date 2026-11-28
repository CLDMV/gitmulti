/**
 *
 *	@Project: gitmulti
 *	@Filename: scripts/build.mjs
 *	@Date: 2026-11-28T18:25:00-08:00 (1795919100)
 *	@Author: Nate Corcoran <CLDMV>
 *	@Email: <Shinrai@users.noreply.github.com>
 *	-----
 *	@Last modified by: Nate Corcoran <CLDMV> (Shinrai@users.noreply.github.com)
 *	@Last modified time: 2026-11-28T18:25:00-08:00 (1795919100)
 *	-----
 *	@Copyright: Copyright (c) 2013-2026 Catalyzed Motivation Inc. All rights reserved.
 *
 */

/**
 * @fileoverview Builds dist/ and bin/ from src/: one minified file per source module, nothing bundled.
 *
 * esbuild minifies each `src/**\/*.mjs` file on its own (`bundle: false`) into dist/ at the same relative path, keeping
 * names for stack traces. The hand-written CommonJS entry (src/index.cjs) is copied verbatim. The executable
 * src/bin/gitmulti.mjs is minified into bin/gitmulti.mjs with its one relative import (`../cli.mjs`) repointed at the
 * built library (`../dist/cli.mjs`), so the published bin stays a few lines and carries no copy of the library.
 * commander stays an external package import; consumers install it from `dependencies`.
 */
import { copyFileSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build, transform } from "esbuild";

const root = fileURLToPath(new URL("..", import.meta.url));
const src = path.join(root, "src");
const dist = path.join(root, "dist");
const bin = path.join(root, "bin");

// engines.node is >=22.12.0; the build must not emit syntax newer than that.
const shared = { format: "esm", platform: "node", target: "node22", minify: true, keepNames: true };

rmSync(dist, { recursive: true, force: true });
rmSync(bin, { recursive: true, force: true });

const entryPoints = readdirSync(src, { recursive: true })
	.map(String)
	.filter((file) => file.endsWith(".mjs") && !file.startsWith("bin" + path.sep))
	.map((file) => path.join(src, file));

await build({
	...shared,
	entryPoints,
	outdir: dist,
	outbase: src,
	outExtension: { ".js": ".mjs" },
	bundle: false,
	sourcemap: true,
	logLevel: "warning"
});

copyFileSync(path.join(src, "index.cjs"), path.join(dist, "index.cjs"));

// The source imports the library as ../cli.mjs (src/cli.mjs); next to bin/ the built copy is ../dist/cli.mjs.
const binSource = readFileSync(path.join(src, "bin", "gitmulti.mjs"), "utf8");
const rewritten = binSource.replace('from "../cli.mjs"', 'from "../dist/cli.mjs"');
if (rewritten === binSource) throw new Error('src/bin/gitmulti.mjs: expected an import from "../cli.mjs" to repoint at dist/');

const out = await transform(rewritten, { ...shared, sourcefile: "../src/bin/gitmulti.mjs", sourcemap: "external" });
mkdirSync(bin, { recursive: true });
writeFileSync(path.join(bin, "gitmulti.mjs"), out.code + "//# sourceMappingURL=gitmulti.mjs.map\n");
writeFileSync(path.join(bin, "gitmulti.mjs.map"), out.map);
