import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  base: "/Quantum-Gate-Golf/",
  plugins: [react()],
  build: {
    license: { fileName: "THIRD_PARTY_NOTICES.txt" },
  },
});
