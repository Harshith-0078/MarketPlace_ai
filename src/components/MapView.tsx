"use client";

import dynamic from "next/dynamic";
import { LoaderCircle } from "lucide-react";
import type { MapCanvasProps } from "./MapCanvas";

const MapCanvas = dynamic(() => import("./MapCanvas"), {
  ssr: false,
  loading: () => (
    <div className="map-loading">
      <LoaderCircle size={18} className="spin" aria-hidden="true" />
      Loading map…
    </div>
  ),
});

export function MapView(props: MapCanvasProps) {
  return <MapCanvas {...props} />;
}
