"use client";

import { useState } from "react";
import { useCartoStore } from "@/lib/store/carto-store";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  Map, Search, Database, Wrench, Printer, CheckCircle2,
  ChevronRight, ChevronLeft, Sparkles, X,
} from "lucide-react";

const STEPS = [
  {
    icon: Sparkles,
    title: "Bienvenue dans la Cartothèque Kankyo",
    description: "L'outil cartographique pour créer des cartes professionnelles pour vos rapports d'étude (EIES, EIESA, audits environnementaux).",
    tips: [
      "Aucune compétence technique requise",
      "Données libres d'accès (OpenStreetMap)",
      "Fonctionne hors connexion après téléchargement",
    ],
  },
  {
    icon: Search,
    title: "1. Recherchez un lieu",
    description: "Utilisez la barre de recherche pour trouver une commune, un village ou un site. Tapez par exemple « Korhogo » et appuyez sur Entrée.",
    tips: [
      "La carte se centre automatiquement sur le lieu trouvé",
      "Vous pouvez aussi naviguer manuellement en cliquant-glissant la carte",
      "Utilisez les boutons +/- pour zoomer",
    ],
  },
  {
    icon: Map,
    title: "2. Délimitez votre zone d'étude",
    description: "Cliquez sur l'icône rectangle ou polygone en haut à gauche de la carte, puis dessinez votre zone d'étude.",
    tips: [
      "Rectangle : cliquez-glissez pour définir les coins",
      "Polygone : cliquez chaque sommet, double-cliquez pour fermer",
      "La surface est calculée automatiquement",
    ],
  },
  {
    icon: Database,
    title: "3. Téléchargez les données",
    description: "Dans la « Bibliothèque de données », sélectionnez votre pays puis cliquez sur « Tout télécharger » pour obtenir toutes les couches (hydrologie, routes, bâti, etc.).",
    tips: [
      "Les données sont stockées localement pour réutilisation",
      "Le téléchargement peut prendre 2-5 minutes par pays",
      "Vous pouvez aussi télécharger couche par couche",
    ],
  },
  {
    icon: Wrench,
    title: "4. Analysez et personnalisez",
    description: "Utilisez les panneaux d'outils pour classifier les cours d'eau (Strahler), créer des buffers, générer un MNT, ou appliquer des filtres d'imagerie.",
    tips: [
      "Mode simple : cache les panneaux avancés",
      "Mode complet : tous les outils SIG professionnels",
      "Toujours exportable vers QGIS pour les traitements complexes",
    ],
  },
  {
    icon: Printer,
    title: "5. Mettez en page pour le rapport",
    description: "Renseignez le titre, sous-titre, auteur, puis cliquez « Aperçu carte pour rapport ». Exportez en PDF pour l'insérer dans votre rapport.",
    tips: [
      "Formats A4/A3 portrait et paysage",
      "Légende, flèche du nord et échelle automatiques",
      "Le PDF peut être inséré directement dans Word",
    ],
  },
];

export function Onboarding() {
  const open = useCartoStore((s) => !s.onboardingCompleted);
  const complete = useCartoStore((s) => s.setOnboardingCompleted);
  const setSimpleMode = useCartoStore((s) => s.setSimpleMode);
  const [step, setStep] = useState(0);

  if (!open) return null;

  const isLast = step === STEPS.length - 1;
  const current = STEPS[step];
  const Icon = current.icon;

  function handleNext() {
    if (isLast) {
      complete(true);
    } else {
      setStep(step + 1);
    }
  }

  function handleSkip() {
    complete(true);
  }

  function handleStartSimple() {
    setSimpleMode(true);
    complete(true);
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && handleSkip()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-md bg-emerald-700 text-white">
              <Icon className="h-4 w-4" />
            </div>
            {current.title}
          </DialogTitle>
          <button
            onClick={handleSkip}
            className="absolute right-4 top-4 rounded-full p-1 hover:bg-muted"
            aria-label="Passer"
          >
            <X className="h-4 w-4" />
          </button>
        </DialogHeader>

        <div className="py-2">
          <p className="text-sm text-muted-foreground leading-relaxed">
            {current.description}
          </p>
          <ul className="mt-4 space-y-1.5">
            {current.tips.map((tip, i) => (
              <li key={i} className="flex items-start gap-2 text-xs">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600 mt-0.5" />
                <span className="text-muted-foreground">{tip}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Progress dots */}
        <div className="flex items-center justify-center gap-1.5 py-2">
          {STEPS.map((_, i) => (
            <div
              key={i}
              className={`h-1.5 rounded-full transition-all ${
                i === step ? "w-6 bg-emerald-600" : "w-1.5 bg-muted"
              }`}
            />
          ))}
        </div>

        {/* Actions */}
        <div className="flex items-center justify-between gap-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => (step === 0 ? handleSkip() : setStep(step - 1))}
            className="text-xs"
          >
            {step === 0 ? "Passer" : (
              <>
                <ChevronLeft className="h-3.5 w-3.5" />
                Précédent
              </>
            )}
          </Button>
          <div className="text-[10px] text-muted-foreground">
            Étape {step + 1} / {STEPS.length}
          </div>
          {isLast ? (
            <div className="flex gap-1.5">
              <Button
                variant="outline"
                size="sm"
                onClick={handleStartSimple}
                className="text-xs gap-1"
              >
                <Sparkles className="h-3 w-3" />
                Mode simple
              </Button>
              <Button size="sm" onClick={handleNext} className="text-xs gap-1">
                Commencer
                <ChevronRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          ) : (
            <Button size="sm" onClick={handleNext} className="text-xs gap-1">
              Suivant
              <ChevronRight className="h-3.5 w-3.5" />
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
