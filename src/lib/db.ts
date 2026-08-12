import { PrismaClient } from '@prisma/client'

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined
}

/**
 * Renvoie le client Prisma, en le créant paresseusement au premier appel
 * réel (et non au chargement du module). Le moteur Prisma (natif ou wasm)
 * n'est ainsi requis que lorsqu'une route touche vraiment la base — ce qui
 * rend `next build` et toutes les autres fonctionnalités (carte, Overpass,
 * géocodage, DEM, mesures, impression...) totalement indépendantes de la
 * disponibilité de Prisma. Les routes appelantes doivent envelopper cet
 * appel dans un try/catch pour renvoyer une erreur propre si la base n'est
 * pas disponible (voir /api/datasets/*).
 */
export function getDb(): PrismaClient {
  if (!globalForPrisma.prisma) {
    globalForPrisma.prisma = new PrismaClient()
    if (process.env.NODE_ENV !== 'production') {
      // conservé pour le hot-reload en dev, comme avant
      globalForPrisma.prisma = globalForPrisma.prisma
    }
  }
  return globalForPrisma.prisma
}
