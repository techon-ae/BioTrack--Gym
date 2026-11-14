import React from "react";

/** The Tempo logo mark: a fingerprint drawn as a loop of arcs on a blue tile. */
export const BrandMark: React.FC<{ className?: string }> = ({ className = "h-9 w-9" }) => (
  <img src="/logo.svg" alt="Tempo" className={className} draggable={false} />
);
