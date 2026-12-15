import { createFileRoute } from "@tanstack/react-router";
import { BRAND } from "@/config/brand";

export const Route = createFileRoute("/manifest.webmanifest")({
  server: {
    handlers: {
      GET: () =>
        new Response(
          JSON.stringify({
            name: `${BRAND.name} — ferramentas de PDF`,
            short_name: BRAND.shortName,
            description: BRAND.pitch,
            lang: "pt-BR",
            start_url: "/",
            display: "standalone",
            background_color: BRAND.colors.paper,
            theme_color: BRAND.colors.primary,
            icons: [
              { src: "/brand/icon-192.png", sizes: "192x192", type: "image/png" },
              { src: "/brand/logo-512.png", sizes: "512x512", type: "image/png" },
              {
                src: "/brand/icon-maskable-512.png",
                sizes: "512x512",
                type: "image/png",
                purpose: "maskable",
              },
            ],
          }),
          {
            headers: {
              "content-type": "application/manifest+json",
              "cache-control": "public, max-age=86400",
            },
          },
        ),
    },
  },
});
