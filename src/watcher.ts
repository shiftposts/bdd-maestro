import { watch } from "chokidar";
import type { Config } from "./types.js";
import { generate, writeFlows } from "./generator.js";

export function startWatcher(
  config: Config,
  cwd: string = process.cwd()
): { close: () => Promise<void> } {
  const watchPaths = [...config.features, ...config.steps];
  let debounceTimer: ReturnType<typeof setTimeout> | null = null;

  const rebuild = async () => {
    try {
      console.log("Regenerating flows...");
      const result = await generate(config, cwd);

      if (result.unmatched.length > 0) {
        console.warn(`\n${result.unmatched.length} unmatched step(s):`);
        for (const u of result.unmatched) {
          console.warn(`  ${u.file}:${u.line} — ${u.text}`);
        }
      }

      const written = writeFlows(result.flows, config.outputDir, cwd);
      console.log(`Generated ${written.length} flow(s).`);
    } catch (err) {
      console.error("Error during generation:", err);
    }
  };

  const debouncedRebuild = () => {
    if (debounceTimer) clearTimeout(debounceTimer);
    debounceTimer = setTimeout(rebuild, 300);
  };

  const watcher = watch(watchPaths, {
    cwd,
    ignoreInitial: true,
  });

  watcher.on("add", debouncedRebuild);
  watcher.on("change", debouncedRebuild);
  watcher.on("unlink", debouncedRebuild);

  return {
    close: () => watcher.close(),
  };
}
