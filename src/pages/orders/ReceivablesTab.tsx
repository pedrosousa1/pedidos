import React, { useMemo, useState } from "react";
import api from "../../services/api";
import { notify, getErrorMessage } from "../../utils/notify";
import { fmtCurrency, fmtDate, daysBetween } from "../../utils/format";
import { downloadCSV } from "../../utils/csv";
import { openWhatsApp } from "../../utils/whatsapp";
import { FaMoneyBillWave, FaCheck, FaUndo, FaWhatsapp, FaFileExcel } from "react-icons/fa";

export interface Installment {
  id: number;
  number: number;
  dueDate: string;
  amount: number;
  paidAt: string | null;
  order: {
    id: number;
    orderNumber: string;
    paymentMethod: string;
    client: { id: number; companyName: string; phone?: string };
    factory: { id: number; name: string };
  };
}

type Filter = "open" | "overdue" | "week" | "paid" | "all";

/** Situação da parcela em relação a hoje. */
export function installmentStatus(i: Installment, today = new Date()) {
  if (i.paidAt) return "paid" as const;
  const diff = daysBetween(today, new Date(i.dueDate));
  if (diff < 0) return "overdue" as const;
  if (diff <= 7) return "soon" as const;
  return "open" as const;
}

interface Props {
  installments: Installment[];
  loading: boolean;
  onChanged: () => void;
}

const ReceivablesTab: React.FC<Props> = ({ installments, loading, onChanged }) => {
  const [filter, setFilter] = useState<Filter>("open");
  const [busyId, setBusyId] = useState<number | null>(null);

  const today = useMemo(() => new Date(), []);

  const totals = useMemo(() => {
    let open = 0, overdue = 0, soon = 0, paid = 0;
    installments.forEach((i) => {
      const st = installmentStatus(i, today);
      if (st === "paid") paid += i.amount;
      else {
        open += i.amount;
        if (st === "overdue") overdue += i.amount;
        if (st === "soon") soon += i.amount;
      }
    });
    return { open, overdue, soon, paid };
  }, [installments, today]);

  // Quantas parcelas cada pedido tem (para mostrar "2/3").
  const countByOrder = useMemo(() => {
    const map = new Map<number, number>();
    installments.forEach((i) => map.set(i.order.id, (map.get(i.order.id) || 0) + 1));
    return map;
  }, [installments]);

  const visible = installments.filter((i) => {
    const st = installmentStatus(i, today);
    if (filter === "all") return true;
    if (filter === "paid") return st === "paid";
    if (filter === "overdue") return st === "overdue";
    if (filter === "week") return st === "soon" || st === "overdue";
    return st !== "paid";
  });

  const togglePaid = (i: Installment) => {
    setBusyId(i.id);
    api
      .patch(`/receivables/${i.id}`, { paid: !i.paidAt })
      .then(() => {
        notify.success(i.paidAt ? "Pagamento desfeito." : "Parcela marcada como paga.");
        onChanged();
      })
      .catch((err) => notify.error(getErrorMessage(err, "Não foi possível atualizar a parcela.")))
      .finally(() => setBusyId(null));
  };

  const remind = (i: Installment) => {
    const msg =
      `Olá! Passando para lembrar do boleto do pedido ${i.order.orderNumber} (${i.order.factory.name}), ` +
      `parcela ${i.number}/${countByOrder.get(i.order.id) || 1}, no valor de ${fmtCurrency(i.amount)}, ` +
      `com vencimento em ${fmtDate(i.dueDate)}. Qualquer dúvida, estou à disposição.`;
    openWhatsApp(i.order.client.phone, msg);
  };

  const exportCSV = () =>
    downloadCSV(
      "contas-a-receber",
      ["Vencimento", "Pedido", "Cliente", "Fábrica", "Parcela", "Valor", "Situação", "Pago em"],
      visible.map((i) => [
        fmtDate(i.dueDate),
        i.order.orderNumber,
        i.order.client.companyName,
        i.order.factory.name,
        `${i.number}/${countByOrder.get(i.order.id) || 1}`,
        i.amount,
        { paid: "Pago", overdue: "Vencida", soon: "A vencer", open: "Em aberto" }[installmentStatus(i, today)],
        i.paidAt ? fmtDate(i.paidAt) : "",
      ])
    );

  const filters: { key: Filter; label: string }[] = [
    { key: "open", label: "Em aberto" },
    { key: "overdue", label: "Vencidas" },
    { key: "week", label: "Vencem em 7 dias" },
    { key: "paid", label: "Pagas" },
    { key: "all", label: "Todas" },
  ];

  const badge = (i: Installment) => {
    const st = installmentStatus(i, today);
    if (st === "paid") return <span className="badge badge-success">Paga em {fmtDate(i.paidAt!)}</span>;
    const diff = daysBetween(today, new Date(i.dueDate));
    if (st === "overdue") return <span className="badge badge-danger">Vencida há {Math.abs(diff)} dia(s)</span>;
    if (st === "soon") return <span className="badge badge-warning">{diff === 0 ? "Vence hoje" : `Vence em ${diff} dia(s)`}</span>;
    return <span className="badge badge-neutral">Em aberto</span>;
  };

  return (
    <>
      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-label">Em aberto</div>
          <div className="stat-value">{fmtCurrency(totals.open)}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Vencido</div>
          <div className="stat-value" style={{ color: totals.overdue > 0 ? "var(--color-danger)" : undefined }}>
            {fmtCurrency(totals.overdue)}
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Vence em 7 dias</div>
          <div className="stat-value">{fmtCurrency(totals.soon)}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Recebido</div>
          <div className="stat-value" style={{ color: "var(--color-success)" }}>{fmtCurrency(totals.paid)}</div>
        </div>
      </div>

      <div className="orders-section">
        <div className="orders-section-header">
          <FaMoneyBillWave className="orders-section-icon" />
          <h2>Contas a Receber</h2>
          <button className="btn btn-ghost btn-icon-sm" onClick={exportCSV} disabled={visible.length === 0}>
            <FaFileExcel /> Exportar Excel/CSV
          </button>
        </div>

        <div className="filters-row">
          {filters.map((f) => (
            <button key={f.key} type="button" className={`chip ${filter === f.key ? "active" : ""}`} onClick={() => setFilter(f.key)}>
              {f.label}
            </button>
          ))}
        </div>

        {loading ? (
          <p className="no-orders-msg">Carregando...</p>
        ) : installments.length === 0 ? (
          <p className="no-orders-msg">
            Nenhuma parcela por enquanto. Pedidos com pagamento em boleto/prazo geram as parcelas automaticamente.
          </p>
        ) : visible.length === 0 ? (
          <p className="no-orders-msg">Nenhuma parcela neste filtro.</p>
        ) : (
          <div className="table-wrap">
            <table className="orders-table">
              <thead>
                <tr>
                  <th className="nw">Vencimento</th>
                  <th>Pedido</th>
                  <th>Cliente</th>
                  <th className="hide-lg">Fábrica</th>
                  <th>Parcela</th>
                  <th className="text-right">Valor</th>
                  <th>Situação</th>
                  <th className="text-center">Ações</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((i) => (
                  <tr key={i.id}>
                    <td className="nw">{fmtDate(i.dueDate)}</td>
                    <td><span className="order-number">{i.order.orderNumber}</span></td>
                    <td><strong>{i.order.client.companyName}</strong></td>
                    <td className="hide-lg">{i.order.factory.name}</td>
                    <td>{i.number}/{countByOrder.get(i.order.id) || 1}</td>
                    <td className="order-total text-right">{fmtCurrency(i.amount)}</td>
                    <td>{badge(i)}</td>
                    <td className="text-center">
                      <div className="row-actions">
                        <button
                          className={`btn btn-icon-sm ${i.paidAt ? "btn-ghost" : "btn-success"}`}
                          onClick={() => togglePaid(i)}
                          disabled={busyId === i.id}
                          title={i.paidAt ? "Desfazer pagamento" : "Marcar como paga"}
                        >
                          {i.paidAt ? <><FaUndo /> Desfazer</> : <><FaCheck /> Paga</>}
                        </button>
                        {!i.paidAt && (
                          <button
                            className="btn btn-ghost btn-icon-square"
                            onClick={() => remind(i)}
                            title="Lembrar o cliente pelo WhatsApp"
                            aria-label="Lembrar o cliente pelo WhatsApp"
                            style={{ color: "#16a34a" }}
                          >
                            <FaWhatsapp />
                          </button>
                        )}
                      </div>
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

export default ReceivablesTab;
