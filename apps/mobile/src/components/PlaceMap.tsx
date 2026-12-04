/** The map used by the screens: Google's own where it can be shown, else the tile map. */
import React from "react";
import { loadNativeMap } from "@/lib/nativeMap";
import { TileMap, type MapProps } from "./TileMap";

export type { MapPin, MapRing } from "./TileMap";

const Native = loadNativeMap();

export const PlaceMap: React.FC<MapProps> = (props) => (Native ? <Native {...props} /> : <TileMap {...props} />);
