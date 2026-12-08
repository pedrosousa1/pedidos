import React, { useCallback, useEffect, useState } from "react";
import api from "../../services/api";
import { notify, getErrorMessage } from "../../utils/notify";
import { fmtCurrency, fmtDate } from "../../utils/format";
import { downloadCSV } from "../../utils/csv";
import { printReport } from "../../utils/printReport";
import { FaPercent, FaCheck, FaTimes, FaFileExcel, FaFilePdf, FaUndo } from "react-icons/fa";

interface CommissionRow {
  factoryId: number;
  name: string;
  active: boolean;
  // null = ainda não definida.
  percentage: number | null;
  ordersCount: number;
  salesTotal: number;
  commissionTotal: number;
  receivedTotal: number;
  pendingTotal: number;
}

interface OrderCommission {
  orderId: number;
  orderNumber: string;
  createdAt: string;
  factoryName: string;
  clientName: string;
  total: number;
  percentage: number | null;
  commission: number;
  paidAt: string | null;
}

const formatPercent = (p: number | null) => (p === null ? "" : String(p).replace(".", ","));
const parsePercent = (value: string) => Number(value.trim().replace(",", "."));

type StatusFilter = "all" | "pending" | "received";

const CommissionsTab: React.FC = () => {
  const [rows, setRows] = useState<CommissionRow[]>([]);
  const [orders, setOrders] = useState<OrderCommission[]>([]);
  const [loading, setLoading] = useState(true);
  // Mês no formato AAAA-MM; vazio = todas as vendas.
  const [month, setMonth] = useState("");
  const [status, setStatus] = useState<StatusFilter>("all");
  // Valor digitado em cada linha (por fábrica), ainda não salvo.
  const [drafts, setDrafts] = useState<Record<number, string>>({});
  const [savingId, setSavingId] = useState<number | null>(null);
  const [busyOrderId, setBusyOrderId] = useState<number | null>(null);

  const load = useCallback(() => {
    const params = { month: month || undefined };
    return Promise.all([api.get("/commissions", { params }), api.get("/commissions/orders", { params })])
      .then(([summary, perOrder]) => {
        const data: CommissionRow[] = summary.data;
        setRows(data);
        setOrders(perOrder.data);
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
        notify.success(`Comissão de ${row.name} salva. Vale para os próximos pedidos.`);
        return load();
      })
      .catch((err) => notify.error(getErrorMessage(err, "Não foi possível salvar a comissão.")))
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
      .catch((err) => notify.error(getErrorMessage(err, "Não foi possível remover a comissão.")))
      .finally(() => setSavingId(null));
  };

  const togglePaid = (o: OrderCommission) => {
    setBusyOrderId(o.orderId);
    api
      .patch(`/orders/${o.orderId}/commission-paid`, { paid: !o.paidAt })
      .then(() => {
        notify.success(o.paidAt ? "Comissão voltou para pendente." : "Comissão marcada como recebida.");
        return load();
      })
      .catch((err) => notify.error(getErrorMessage(err, "Não foi possível atualizar a comissão.")))
      .finally(() => setBusyOrderId(null));
  };

  const totalSales = rows.reduce((s, r) => s + r.salesTotal, 0);
  const totalCommission = rows.reduce((s, r) => s + r.commissionTotal, 0);
  const totalReceived = rows.reduce((s, r) => s + r.receivedTotal, 0);
  const totalPending = rows.reduce((s, r) => s + r.pendingTotal, 0);

  const visibleOrders = orders.filter((o) =>
    status === "all" ? true : status === "received" ? !!o.paidAt : !o.paidAt && o.commission > 0
  );

  const periodLabel = month ? `Mês ${month.split("-").reverse().join("/")}` : "Todo o período";

  const orderRows = () =>
    visibleOrders.map((o) => [
      o.orderNumber,
      fmtDate(o.createdAt),
      o.clientName,
      o.factoryName,
      o.total,
      o.percentage === null ? "" : `${formatPercent(o.percentage)}%`,
      o.commission,
      o.paidAt ? `Recebida em ${fmtDate(o.paidAt)}` : o.commission > 0 ? "Pendente" : "—",
    ]);
  const orderHeader = ["Pedido", "Data", "Cliente", "Fábrica", "Venda", "%", "Comissão", "Situação"];

  const exportCSV = () =>
    downloadCSV(`comissoes-${month || "todas"}`, orderHeader, orderRows());

  const exportPDF = () => {
    const ok = printReport({
      title: "Relatório de Comissões",
      subtitle: periodLabel,
      summary: [
        { label: "Vendas", value: fmtCurrency(totalSales) },
        { label: "Comissão total", value: fmtCurrency(totalCommission) },
        { label: "Recebida", value: fmtCurrency(totalReceived) },
        { label: "Pendente", value: fmtCurrency(totalPending) },
      ],
      header: orderHeader,
      rows: orderRows().map((r) => [r[0], r[1], r[2], r[3], fmtCurrency(Number(r[4])), r[5], fmtCurrency(Number(r[6])), r[7]] as (string | number)[]),
      alignRight: [4, 5, 6],
    });
    if (!ok) notify.warning("Permita pop-ups no navegador para gerar o PDF.");
  };

  return (
    <>
      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-label">Vendas no período</div>
          <div className="stat-value">{fmtCurrency(totalSales)}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Comissão total</div>
          <div className="stat-value">{fmtCurrency(totalCommission)}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Já recebida</div>
          <div className="stat-value" style={{ color: "var(--color-success)" }}>{fmtCurrency(totalReceived)}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">A receber</div>
          <div className="stat-value" style={{ color: totalPending > 0 ? "var(--color-warning)" : undefined }}>
            {fmtCurrency(totalPending)}
          </div>
        </div>
      </div>

      <div className="orders-section" style={{ marginBottom: "1.5rem" }}>
        <div className="orders-section-header">
          <FaPercent className="orders-section-icon" />
          <h2>Percentual por Fábrica</h2>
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
        <p className="section-pad text-muted" style={{ paddingBottom: 0 }}>
          O percentual fica gravado em cada pedido no momento da venda: mudar aqui vale só para os próximos pedidos
          (e para pedidos que ainda estavam sem percentual).
        </p>

        {loading ? (
          <p className="no-orders-msg">Carregando comissões...</p>
        ) : rows.length === 0 ? (
          <p className="no-orders-msg">Cadastre uma fábrica para definir as comissões.</p>
        ) : (
          <div className="table-wrap">
            <table className="orders-table">
              <thead>
                <tr>
                  <th className="hide-lg">Fábrica</th>
                  <th className="text-center">Percentual atual</th>
                  <th className="text-right hide-md">Pedidos</th>
                  <th className="text-right hide-sm">Vendas</th>
                  <th className="text-right">Comissão</th>
                  <th className="text-right">A receber</th>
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
                      <td className="text-center">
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
                            className="btn btn-success btn-icon-square"
                            onClick={() => handleSave(row)}
                            disabled={busy || !dirty}
                            title="Salvar percentual"
                            aria-label="Salvar percentual"
                          >
                            <FaCheck />
                          </button>
                          {row.percentage !== null && (
                            <button
                              type="button"
                              className="btn btn-ghost btn-icon-square"
                              onClick={() => handleClear(row)}
                              disabled={busy}
                              title="Remover percentual"
                              aria-label="Remover percentual"
                              style={{ color: "var(--color-danger)" }}
                            >
                              <FaTimes />
                            </button>
                          )}
                        </div>
                      </td>
                      <td className="text-right hide-md">{row.ordersCount}</td>
                      <td className="text-right hide-sm">{fmtCurrency(row.salesTotal)}</td>
                      <td className="text-right">{fmtCurrency(row.commissionTotal)}</td>
                      <td className="order-total text-right">
                        {row.percentage === null && row.commissionTotal === 0 ? (
                          <span className="muted-text">Sem comissão definida</span>
                        ) : (
                          fmtCurrency(row.pendingTotal)
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="orders-section">
        <div className="orders-section-header">
          <FaPercent className="orders-section-icon" />
          <h2>Comissão por Pedido</h2>
          <button className="btn btn-ghost btn-icon-sm" onClick={exportCSV} disabled={visibleOrders.length === 0}>
            <FaFileExcel /> Excel/CSV
          </button>
          <button className="btn btn-ghost btn-icon-sm" onClick={exportPDF} disabled={visibleOrders.length === 0}>
            <FaFilePdf /> Relatório PDF
          </button>
        </div>

        <div className="filters-row">
          {([
            ["all", "Todos"],
            ["pending", "Pendentes"],
            ["received", "Recebidas"],
          ] as [StatusFilter, string][]).map(([key, label]) => (
            <button key={key} type="button" className={`chip ${status === key ? "active" : ""}`} onClick={() => setStatus(key)}>
              {label}
            </button>
          ))}
          <span className="spacer" />
          <span className="text-muted">{periodLabel}</span>
        </div>

        {loading ? (
          <p className="no-orders-msg">Carregando...</p>
        ) : visibleOrders.length === 0 ? (
          <p className="no-orders-msg">Nenhum pedido neste filtro.</p>
        ) : (
          <div className="table-wrap">
            <table className="orders-table">
              <thead>
                <tr>
                  <th>Pedido</th>
                  <th className="hide-sm">Data</th>
                  <th>Cliente</th>
                  <th className="hide-lg">Fábrica</th>
                  <th className="text-right">Venda</th>
                  <th className="text-right hide-md">%</th>
                  <th className="text-right">Comissão</th>
                  <th>Situação</th>
                  <th className="text-center">Ação</th>
                </tr>
              </thead>
              <tbody>
                {visibleOrders.map((o) => (
                  <tr key={o.orderId}>
                    <td><span className="order-number">{o.orderNumber}</span></td>
                    <td className="nw hide-sm">{fmtDate(o.createdAt)}</td>
                    <td>{o.clientName}</td>
                    <td className="hide-lg">{o.factoryName}</td>
                    <td className="text-right">{fmtCurrency(o.total)}</td>
                    <td className="text-right hide-md">{o.percentage === null ? "—" : `${formatPercent(o.percentage)}%`}</td>
                    <td className="order-total text-right">{fmtCurrency(o.commission)}</td>
                    <td>
                      {o.paidAt ? (
                        <span className="badge badge-success">Recebida {fmtDate(o.paidAt)}</span>
                      ) : o.commission > 0 ? (
                        <span className="badge badge-warning">Pendente</span>
                      ) : (
                        <span className="badge badge-neutral">Sem comissão</span>
                      )}
                    </td>
                    <td className="text-center">
                      {(o.commission > 0 || o.paidAt) && (
                        <button
                          className={`btn btn-icon-sm ${o.paidAt ? "btn-ghost" : "btn-success"}`}
                          onClick={() => togglePaid(o)}
                          disabled={busyOrderId === o.orderId}
                        >
                          {o.paidAt ? <><FaUndo /> Desfazer</> : <><FaCheck /> Recebida</>}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
};

export default CommissionsTab;
