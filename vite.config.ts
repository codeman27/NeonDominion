import { defineConfig } from "vite";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const { version } = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8")) as { version: string };
const buildTime = new Date().toISOString();

export default defineConfig({
  base: "./",
  build: { target: "es2022" },
  define: {
    __APP_VERSION__: JSON.stringify(version),
    __BUILD_TIME__: JSON.stringify(buildTime),
  },
  plugins: [{
    name: "offline-precache",
    apply: "build",
    writeBundle(options) {
      const dir = options.dir ?? "dist";
      const files = (path = ""): string[] => readdirSync(join(dir, path), { withFileTypes: true })
        .flatMap(entry => {
          const name = path ? `${path}/${entry.name}` : entry.name;
          return entry.isDirectory() ? files(name) : [name];
        });
      const workerPath = join(dir, "sw.js");
      const worker = readFileSync(workerPath, "utf8");
      const precache = files().filter(file => file !== "sw.js").sort();
      const hash = createHash("sha256").update(worker);
      for (const file of precache) hash.update(file).update(readFileSync(join(dir, file)));
      writeFileSync(workerPath, worker
        .replace("/* BUILD_CACHE */", JSON.stringify(`neondominion-${hash.digest("hex").slice(0, 16)}`))
        .replace("/* BUILD_ASSETS */", JSON.stringify(precache.map(file => `./${file}`))));
    },
  }],
});
