// Bundles plugins/<name>/index.ts (or plugins/<name>/src/index.ts) into dist/<name>.js with Bun's bundler,
// as an IIFE opened by the `// @` lines written from plugins/<name>/manifest.ts, and lists them in
// dist/index.json.
// usage: bun scripts/bundle-plugins.ts                        listed plugins into dist/, with index.json
//        bun scripts/bundle-plugins.ts --out <dir> [name...]  bundles only, unlisted ones too, for dev builds
import { readdir } from "node:fs/promises";

const root = new URL("../", import.meta.url).pathname;
const args = process.argv.slice(2);
const dev = args[0] === "--out";
if (dev && !args[1]) {
  console.error("usage: bun scripts/bundle-plugins.ts --out <dir> [name...]");
  process.exit(1);
}
const out = dev ? args[1]!.replace(/\/?$/, "/") : `${root}dist/`;
const only = dev ? args.slice(2) : [];

interface Listed {
  name: string;
  description: string;
  warning?: string;
}

// The `// @` lines the runtime reads from the top of a bundle.
const banner = (manifest: Phoenix.Manifest): string => {
  const { permissions: granted = {} } = manifest;
  return [
    `// @description ${manifest.description}`,
    `// @version ${manifest.version}`,
    `// @author ${manifest.author}`,
    manifest.enabled === false && "// @enabled false",
    manifest.warning && `// @warning ${manifest.warning}`,
    manifest.unlisted && "// @unlisted",
    manifest.minSunbird && `// @min-sunbird ${manifest.minSunbird}`,
    granted.gateway?.length && `// @gateway ${granted.gateway.join(" ")}`,
    granted.gatewaySend?.length && `// @gateway-send ${granted.gatewaySend.join(" ")}`,
    ...(granted.discord ?? []).map((route) => `// @discord ${route}`),
    granted.fetch?.length && `// @fetch ${granted.fetch.join(" ")}`,
    granted.stores && "// @stores",
    granted.messages && "// @messages",
    granted.bridge && "// @bridge",
    granted.uiTree && "// @ui-tree",
  ]
    .filter((line): line is string => typeof line === "string")
    .join("\n");
};

const findEntry = async (dir: string): Promise<string | undefined> => {
  for (const candidate of [`${dir}/index.ts`, `${dir}/src/index.ts`]) {
    if (await Bun.file(candidate).exists()) return candidate;
  }
};

const index: Listed[] = [];
for (const name of (await readdir(`${root}plugins`)).sort()) {
  const dir = `${root}plugins/${name}`;
  const entry = await findEntry(dir);
  if (!entry || (only.length > 0 && !only.includes(name))) continue;
  const manifest: Phoenix.Manifest = (await import(`${dir}/manifest.ts`)).default;
  // Unlisted plugins ship only in dev builds.
  if (manifest.unlisted && !dev) {
    console.log(`skipped ${name}: unlisted (build it with --out <dir> ${name})`);
    continue;
  }

  const result = await Bun.build({
    entrypoints: [entry],
    format: "iife",
    target: "browser",
    banner: banner(manifest),
    throw: false,
  });
  if (!result.success) {
    for (const log of result.logs) console.error(log);
    process.exit(1);
  }
  for (const log of result.logs) console.warn(log);
  const [output] = result.outputs;
  if (!output) throw new Error(`${name}: bun build produced no output`);
  await Bun.write(`${out}${name}.js`, output);

  index.push({
    name,
    description: manifest.description,
    ...(manifest.warning ? { warning: manifest.warning } : {}),
  });
}
if (!dev) await Bun.write(`${out}index.json`, JSON.stringify(index, null, 2) + "\n");
console.log(index.length ? `bundled ${index.map((p) => p.name).join(", ")}` : "no plugins bundled");
