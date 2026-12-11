import { defineConfig } from "@neon/config/v1";

export default defineConfig({
  // Declare your Neon services here
  auth: false,
  functions: {
    hello: {
      name: "Grand Sea World Pulse",
      source: "./hello.ts",
      env: {
        ORIGIN_SECRET: { value: process.env.ORIGIN_SECRET, required: true },
      },
    },
    almanac: {
      name: "Grand Sea Bounty Almanac",
      source: "./functions/almanac.ts",
      env: {
        ORIGIN_SECRET: { value: process.env.ORIGIN_SECRET, required: true },
      },
    },
    assetproc: {
      name: "Voyage Pack Upload Processor",
      source: "./functions/assetproc.ts",
      env: {
        ORIGIN_SECRET: { value: process.env.ORIGIN_SECRET, required: true },
      },
    },
  },
  buckets: {
    "voyage-packs": { access: "private" },
  },
  triggers: {
    "grand-sea-almanac": {
      type: "schedule",
      function: "almanac",
      cron: "0 * * * *",
      functionPath: "/cron",
    },
    "on-voyage-pack-upload": {
      type: "storage_object_created",
      function: "assetproc",
      bucket: "voyage-packs",
      prefix: "packs/",
      functionPath: "/object",
    },
  },
  // Branch policy: per-branch tuning
  branch: (branch) => {
    if (branch.isDefault) {
      // Default branch: no overrides, uses project defaults
      return {};
    }
    if (!branch.exists) {
      // New non-default branches: auto-expire
      // Run `neon checkout <name>` to create a new branch with these settings
      return { ttl: "7d" };
    }
    // Existing branch: no changes
    return {};
  },
});
