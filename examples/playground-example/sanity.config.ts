import { defineConfig } from "sanity";
import { structureTool } from "sanity/structure";
import { visionTool } from "@sanity/vision";
import { groqdPlaygroundTool } from "groqd-playground";

export default defineConfig({
  name: "default",
  title: "formidable.com",

  projectId: process.env.SANITY_STUDIO_PROJECT_ID || "",
  dataset: process.env.SANITY_STUDIO_DATASET || "production",

  plugins: [structureTool(), visionTool(), groqdPlaygroundTool({})],

  schema: {
    types: [],
  },
});
