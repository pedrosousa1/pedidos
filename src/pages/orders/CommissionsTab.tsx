import React, { useCallback, useEffect, useState } from "react";
import api from "../../services/api";
import { notify, getErrorMessage } from "../../utils/notify";
import { FaPercent, FaCheck, FaTimes } from "react-icons/fa";

interface CommissionRow {
  factoryId: number;
  name: string;
  active: boolean;
  // null = ainda não definida.
  percentage: number | null;
  ordersCount: number;
  salesTotal: number;
  commissionTotal: number;
}

const fmt = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

const formatPercent = (p: number | null) => (p === null ? "" : String(p).replace(".", ","));

const parsePercent = (value: string) => Number(value.trim().replace(",", "."));

const CommissionsTab: React.FC = () => {
  const [rows, setRows] = useState<CommissionRow[]>([]);
  const [loading, setLoading] = useState(true);
  // Mês no formato AAAA-MM; vazio = todas as vendas.
  const [month, setMonth] = useState("");
  // Valor digitado em cada linha (por fábrica), ainda não salvo.
  const [drafts, setDrafts] = useState<Record<number, string>>({});
  const [savingId, setSavingId] = useState<number | null>(null);

  const load = useCallback(() => {
    return api
      .get("/commissions", { params: { month: month || undefined } })
      .then((res) => {
        const data: CommissionRow[] = res.data;
        setRows(data);
        setDrafts(Object.fromEntries(data.map((r) => [r.factoryId, formatPercent(r.percentage)])));
      })
      .catch((err) => {
        console.error("Erro ao buscar comissões:", err);
        notify.apiError(err, "Não foi possível carregar as comissões.");
      });
  }, [month]);

  useEffect(() => {
    setLoading(true);
    load().finally(() => setLoading(false));
  }, [load]);

  const handleSave = (row: CommissionRow) => {
    const draft = (drafts[row.factoryId] ?? "").trim();
    if (draft === "") {
      notify.warning("Informe o percentual de comissão.");
      return;
    }
    const value = parsePercent(draft);
    if (!Number.isFinite(value) || value < 0 || value > 100) {
      notify.warning("O percentual deve ser um número entre 0 e 100.");
      return;
    }

    setSavingId(row.factoryId);
    api
      .put(`/commissions/${row.factoryId}`, { percentage: value })
      .then(() => {
        notify.success(`Comissão de ${row.name} salva.`);
        return load();
      })
      .catch((err) => {
        console.error("Erro ao salvar comissão:", err);
        notify.error(getErrorMessage(err, "Não foi possível salvar a comissão."));
      })
      .finally(() => setSavingId(null));
  };

  const handleClear = (row: CommissionRow) => {
    setSavingId(row.factoryId);
    api
      .delete(`/commissions/${row.factoryId}`)
      .then(() => {
        notify.success(`Comissão de ${row.name} removida.`);
        return load();
      })
      .catch((err) => {
        console.error("Erro ao remover comissão:", err);
        notify.error(getErrorMessage(err, "Não foi possível remover a comissão."));
      })
      .finally(() => setSavingId(null));
  };

  const totalSales = rows.reduce((s, r) => s + r.salesTotal, 0);
  const totalCommission = rows.reduce((s, r) => s + r.commissionTotal, 0);

  return (
    <div className="orders-section">
      <div className="orders-section-header">
        <FaPercent className="orders-section-icon" />
        <h2>Comissões por Fábrica</h2>
        <label className="commission-month-filter">
          Mês:
          <input type="month" value={month} onChange={(e) => setMonth(e.target.value)} />
          {month && (
            <button type="button" className="btn btn-ghost btn-icon-sm" onClick={() => setMonth("")}>
              Todos
            </button>
          )}
        </label>
      </div>

      {loading ? (
        <p className="no-orders-msg">Carregando comissões...</p>
      ) : rows.length === 0 ? (
        <p className="no-orders-msg">Cadastre uma fábrica para definir as comissões.</p>
      ) : (
        <div style={{ overflowX: "auto" }}>
          <table className="orders-table">
            <thead>
              <tr>
                <th>Fábrica</th>
                <th style={{ textAlign: "center" }}>Comissão (%)</th>
                <th style={{ textAlign: "right" }}>Pedidos</th>
                <th style={{ textAlign: "right" }}>Vendas</th>
                <th style={{ textAlign: "right" }}>Comissão a receber</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const draft = drafts[row.factoryId] ?? "";
                const dirty = draft.trim() !== formatPercent(row.percentage);
                const busy = savingId === row.factoryId;
                return (
                  <tr key={row.factoryId}>
                    <td>
                      <strong>{row.name}</strong>
                      {!row.active && <span className="muted-text"> (inativa)</span>}
                    </td>
                    <td style={{ textAlign: "center" }}>
                      <div className="commission-input">
                        <input
                          type="text"
                          inputMode="decimal"
                          value={draft}
                          placeholder="0"
                          aria-label={`Percentual de comissão de ${row.name}`}
                          onChange={(e) =>
                            setDrafts((prev) => ({ ...prev, [row.factoryId]: e.target.value.replace(/[^\d.,]/g, "") }))
                          }
                          onKeyDown={(e) => {
                            if (e.key === "Enter" && dirty) handleSave(row);
                          }}
                          disabled={busy}
                        />
                        <span>%</span>
                        <button
                          type="button"
                          className="btn btn-success btn-icon-sm"
                          onClick={() => handleSave(row)}
                          disabled={busy || !dirty}
                          title="Salvar percentual"
                        >
                          <FaCheck />
                        </button>
                        {row.percentage !== null && (
                          <button
                            type="button"
                            className="btn btn-ghost btn-icon-sm"
                            onClick={() => handleClear(row)}
                            disabled={busy}
                            title="Remover percentual"
                            style={{ color: "var(--color-danger)" }}
                          >
                            <FaTimes />
                          </button>
                        )}
                      </div>
                    </td>
                    <td style={{ textAlign: "right" }}>{row.ordersCount}</td>
                    <td style={{ textAlign: "right" }}>{fmt(row.salesTotal)}</td>
                    <td className="order-total" style={{ textAlign: "right" }}>
                      {row.percentage === null ? (
                        <span className="muted-text">Sem comissão definida</span>
                      ) : (
                        fmt(row.commissionTotal)
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={3}>Total</td>
                <td style={{ textAlign: "right" }}>{fmt(totalSales)}</td>
                <td style={{ textAlign: "right" }}>{fmt(totalCommission)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </div>
  );
};

export default CommissionsTab;
