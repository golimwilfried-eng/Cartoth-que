// ============================================================
// QGIS export — generate a Python script that creates a QGIS
// project with all currently loaded layers.
// ============================================================

import { downloadBlob } from "./download";
import type { CartoLayer } from "./types";

/**
 * Generate a PyQGIS script that:
 * 1. Creates a new QGIS project
 * 2. Loads each layer as a temporary GeoJSON
 * 3. Applies the color/style from the cartotheque
 * 4. Saves the project as a .qgs file
 *
 * The user runs this script in the QGIS Python console.
 */
export function exportToQgisScript(
  layers: CartoLayer[],
  projectTitle: string
): string {
  const timestamp = new Date().toISOString().slice(0, 19);
  const safeTitle = projectTitle.replace(/['"\\]/g, "");

  const layerScripts = layers
    .map((layer, idx) => {
      const layerName = layer.name.replace(/['"\\]/g, "");
      const color = layer.color;
      const isLine =
        layer.geojson.features.some(
          (f) => f.geometry?.type === "LineString" || f.geometry?.type === "MultiLineString"
        ) && !layer.geojson.features.some(
          (f) => f.geometry?.type === "Polygon" || f.geometry?.type === "MultiPolygon"
        );
      const isPoint = layer.geojson.features.every(
        (f) => f.geometry?.type === "Point" || f.geometry?.type === "MultiPoint"
      );
      const geomType = isPoint ? "Point" : isLine ? "LineString" : "Polygon";

      return `
# --- Layer ${idx + 1}: ${layerName} ---
layer_${idx} = QgsVectorLayer(
    "memory:${layerName}",
    "${layerName}",
    "memory"
)
provider_${idx} = layer_${idx}.dataProvider()
provider_${idx}.addAttributes([
    QgsField("name", QVariant.String),
])
provider_${idx}.addFeatures([
    # Features are loaded from GeoJSON file in the same directory
    # See the companion .geojson file: ${safeFilename(layer.name)}.geojson
])
layer_${idx}.updateFields()

# Style: ${color}
symbol_${idx} = QgsSymbol.defaultSymbol(QgsWkbTypes.${geomType})
symbol_${idx}.setColor(QColor("${color}"))
symbol_${idx}.setWidth(2)
layer_${idx}.setRenderer(QgsSingleSymbolRenderer(symbol_${idx}))

# Load from GeoJSON file (companion export)
gj_path_${idx} = os.path.join(script_dir, "${safeFilename(layer.name)}.geojson")
gj_layer_${idx} = QgsVectorLayer(gj_path_${idx}, "${layerName}", "ogr")
if gj_layer_${idx}.isValid():
    # Apply style
    sym = QgsSymbol.defaultSymbol(gj_layer_${idx}.geometryType())
    sym.setColor(QColor("${color}"))
    sym.setWidth(2)
    gj_layer_${idx}.setRenderer(QgsSingleSymbolRenderer(sym))
    QgsProject.instance().addMapLayer(gj_layer_${idx})
else:
    print(f"⚠️ Failed to load: ${layerName} ({gj_path_${idx}})")
`;
    })
    .join("\n");

  return `# ============================================================
# QGIS Project Generator — Cartothèque Kankyo
# ============================================================
# Generated: ${timestamp}
# Title: ${safeTitle}
# Layers: ${layers.length}
#
# INSTRUCTIONS:
# 1. Export all layer GeoJSON files (companion exports)
# 2. Place this script + the .geojson files in the same directory
# 3. Open QGIS → Plugins → Python Console
# 4. Click "Show editor" → Load this script → Run
# 5. Save the project as .qgs
# ============================================================

import os
from qgis.core import (
    QgsProject, QgsVectorLayer, QgsField, QgsWkbTypes,
    QgsSymbol, QgsSingleSymbolRenderer, QgsCoordinateReferenceSystem
)
from qgis.PyQt.QtGui import QColor
from qgis.PyQt.QtCore import QVariant

# Get the directory where this script lives
script_dir = os.path.dirname(os.path.abspath(__file__))
print(f"Script directory: {script_dir}")

# Set CRS to WGS84 (EPSG:4326)
crs = QgsCoordinateReferenceSystem("EPSG:4326")
QgsProject.instance().setCrs(crs)

# Set project title
QgsProject.instance().setTitle("${safeTitle}")
${layerScripts}

# Zoom to all layers
canvas = iface.mapCanvas()
canvas.zoomToFullExtent()

print(f"✅ Projet QGIS créé avec ${layers.length} couche(s).")
print(f"   Titre: ${safeTitle}")
print(f"   Pensez à sauvegarder le projet (Ctrl+S).")
`;
}

/**
 * Export the QGIS Python script + all layer GeoJSON files as
 * separate downloads (the user places them in the same folder).
 */
export function exportProjectToQgis(
  layers: CartoLayer[],
  projectTitle: string
): void {
  // 1. Generate and download the Python script
  const script = exportToQgisScript(layers, projectTitle);
  downloadBlob(
    script,
    "cartotheque_qgis_export.py",
    "text/x-python"
  );

  // 2. Download each layer as a separate GeoJSON file
  for (const layer of layers) {
    const filename = safeFilename(layer.name) + ".geojson";
    downloadBlob(
      JSON.stringify(layer.geojson, null, 2),
      filename,
      "application/geo+json"
    );
  }
}

function safeFilename(s: string): string {
  return s
    .replace(/[^\w-]+/g, "_")
    .replace(/^_+|_+$/g, "") || "layer";
}
