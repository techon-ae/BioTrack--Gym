import React from "react";

/** A green spreadsheet tile with a white X, the common sign for an Excel file. */
export const ExcelIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true" focusable="false">
    <rect x="2" y="2" width="20" height="20" rx="4.5" fill="#1D6F42" />
    <path d="M13 2h6.5A2.5 2.5 0 0 1 22 4.5V9h-9z" fill="#33C481" />
    <path d="M13 9h9v6h-9z" fill="#21A366" />
    <path d="M13 15h9v4.5a2.5 2.5 0 0 1-2.5 2.5H13z" fill="#107C41" />
    <path d="M6.2 8.2h2.3l1.4 2.5 1.4-2.5h2.3l-2.5 3.8 2.6 3.8h-2.3l-1.5-2.6-1.5 2.6H6.1l2.6-3.8z" fill="#fff" />
  </svg>
);
