import type { NextConfig } from "next";

// "standalone" génère un serveur autonome (node server.js) pour
// l'auto-hébergement. Sur Vercel, ce mode est inutile et casse le build
// (Vercel utilise son propre format de sortie optimisé) — on ne l'active
// donc que hors de Vercel. Vercel définit automatiquement la variable
// d'environnement VERCEL pendant ses builds.
const nextConfig: NextConfig = {
  ...(process.env.VERCEL ? {} : { output: "standalone" as const }),
  typescript: {
    ignoreBuildErrors: true,
  },
  reactStrictMode: false,
};

export default nextConfig;
