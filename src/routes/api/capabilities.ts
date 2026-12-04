import { createFileRoute } from "@tanstack/react-router";
import { getCapabilities } from "@/server/capabilities";

export const Route = createFileRoute("/api/capabilities")({
  server: {
    handlers: {
      GET: async () =>
        new Response(JSON.stringify(getCapabilities()), {
          headers: { "content-type": "application/json", "cache-control": "public, max-age=60" },
        }),
    },
  },
});
