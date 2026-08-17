// fr-FR number/unit formatters — extracted once two components independently defined the same
// byte-identical formatting logic.
export const numberFormatter = (value: number) => value.toLocaleString("fr-FR", { maximumFractionDigits: 0 });
export const minutesFormatter = (value: number) => `${value.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} min`;
export const percentFormatter = (value: number) => `${value.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} %`;

// La Poste Tunisienne's real-world currency.
export const currencyFormatter = (value: number) => `${value.toLocaleString("fr-FR", { maximumFractionDigits: 0 })} TND`;
