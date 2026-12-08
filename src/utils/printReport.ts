const esc = (v: unknown) =>
  String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/**
 * Abre um relatório simples (título, resumo e tabela) numa nova janela já
 * pronta para imprimir / salvar como PDF.
 */
export function printReport(opts: {
  title: string;
  subtitle?: string;
  summary?: { label: string; value: string }[];
  header: string[];
  rows: (string | number)[][];
  alignRight?: number[];
}) {
  const win = window.open("", "_blank");
  if (!win) return false;

  const right = new Set(opts.alignRight || []);
  const head = opts.header.map((h, i) => `<th class="${right.has(i) ? "r" : ""}">${esc(h)}</th>`).join("");
  const body = opts.rows
    .map((r) => `<tr>${r.map((c, i) => `<td class="${right.has(i) ? "r" : ""}">${esc(c)}</td>`).join("")}</tr>`)
    .join("");
  const summary = (opts.summary || [])
    .map((s) => `<div class="card"><span>${esc(s.label)}</span><strong>${esc(s.value)}</strong></div>`)
    .join("");

  win.document.write(`<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"><title>${esc(opts.title)}</title>
<style>
  body{font-family:Arial,sans-serif;color:#1f2937;margin:28px;font-size:12px}
  h1{font-size:20px;margin:0 0 4px} .sub{color:#6b7280;margin-bottom:16px}
  .cards{display:flex;gap:12px;margin-bottom:16px;flex-wrap:wrap}
  .card{border:1px solid #e5e7eb;border-radius:8px;padding:10px 14px;min-width:150px}
  .card span{display:block;color:#6b7280;font-size:11px} .card strong{font-size:15px}
  table{width:100%;border-collapse:collapse} th,td{padding:7px 8px;border-bottom:1px solid #e5e7eb;text-align:left}
  th{background:#f3f4f6;font-size:11px;text-transform:uppercase;letter-spacing:.03em} .r{text-align:right}
  @media print{body{margin:12mm}}
</style></head><body>
<h1>${esc(opts.title)}</h1><div class="sub">${esc(opts.subtitle || "")} · Gerado em ${new Date().toLocaleDateString("pt-BR")}</div>
<div class="cards">${summary}</div>
<table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>
<script>window.onload=function(){window.print()}</script></body></html>`);
  win.document.close();
  return true;
}
