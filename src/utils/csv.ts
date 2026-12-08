type Cell = string | number | boolean | null | undefined | Date;

const escapeCell = (value: Cell) => {
  if (value === null || value === undefined) return "";
  if (value instanceof Date) return value.toLocaleDateString("pt-BR");
  // Números com vírgula decimal, como o Excel em português espera.
  const text = typeof value === "number" ? String(value).replace(".", ",") : String(value);
  return /[";\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

/**
 * Baixa uma planilha .csv (separador ";" e UTF-8 com BOM): abre direto no
 * Excel em português, com acentos corretos, e também serve como CSV comum.
 */
export function downloadCSV(filename: string, header: string[], rows: Cell[][]) {
  const lines = [header, ...rows].map((row) => row.map(escapeCell).join(";"));
  const blob = new Blob(["﻿" + lines.join("\r\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename.endsWith(".csv") ? filename : `${filename}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
