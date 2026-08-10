// fr-FR number/unit formatters — extracted once StatCardsRow.tsx and
// TrendChartsSection.tsx needed the exact same formatting logic
// independently (both had defined byte-identical numberFormatter/
// minutesFormatter/percentFormatter locally). French-only scope
// (implementation-plan.md's locked i18n decision).
export const numberFormatter = (value: number) => value.toLocaleString("fr-FR", { maximumFractionDigits: 0 });
export const minutesFormatter = (value: number) => `${value.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} min`;
export const percentFormatter = (value: number) => `${value.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} %`;

// La Poste Tunisienne's real-world currency — never actually written
// anywhere in the UI before this pass, even though revenue figures were
// always TND-denominated by context.
export const currencyFormatter = (value: number) => `${value.toLocaleString("fr-FR", { maximumFractionDigits: 0 })} TND`;
