// Type declarations for leaflet-minimap (no @types package exists).
declare module "leaflet-minimap" {
  import * as L from "leaflet";

  interface MiniMapOptions {
    position?: L.ControlPosition;
    center?: L.LatLngExpression;
    zoom?: number;
    zoomLevelOffset?: number;
    zoomLevelFixed?: number;
    centerFixed?: boolean;
    autoToggleDisplay?: boolean;
    toggleDisplay?: boolean;
    minimized?: boolean;
    width?: number;
    height?: number;
    collapsedWidth?: number;
    collapsedHeight?: number;
    aimingRectOptions?: L.PathOptions;
    shadowRectOptions?: L.PathOptions;
    strings?: {
      hideText?: string;
      showText?: string;
    };
    mapOptions?: L.MapOptions;
  }

  export class MiniMap extends L.Control {
    constructor(layer: L.Layer, options?: MiniMapOptions);
  }

  const _default: { MiniMap: typeof MiniMap };
  export default _default;
}
