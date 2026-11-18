import React from "react";

/** The Biotec logo mark: a B whose bowls carry fingerprint ridges, on a blue tile. */
export const BrandMark: React.FC<{ className?: string }> = ({ className = "h-9 w-9" }) => (
  <img src="/logo.svg?v=biotec1" alt="Biotec" className={className} draggable={false} />
);
