import { bindings, defineConfig, defineWorker } from "cf/config";

export default defineConfig({
  accountId: "6bad394ca3a478f16ff7ee52782dac65",
  worker: defineWorker({
    name: "dsd-yala-skill-queue",
    entrypoint: "vinext/server/fetch-handler",
    compatibilityDate: "2026-11-27",
    assets: {
      htmlHandling: "none",
      notFoundHandling: "none",
      runWorkerFirst: ["/*", "!/_next/static/*", "!/*/_next/static/*"],
    },
    env: {
      ASSETS: bindings.assets(),
      IMAGES: bindings.images(),
    },
  }),
});
