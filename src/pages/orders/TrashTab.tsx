import React, { useEffect, useState } from "react";
import api from "../../services/api";
import { notify, getErrorMessage } from "../../utils/notify";
import { applyCascadeDiscount } from "../../utils/discount";
import { fmtCurrency, fmtDateTime } from "../../utils/format";
import ConfirmModal from "../../components/ConfirmModal";
import { FaTrashAlt, FaTrashRestore, FaTimesCircle } from "react-icons/fa";

interface TrashedOrder {
  id: number;
  orderNumber: string;
  deletedAt: string;
  client: { companyName: string };
  factory: { name: string };
  items: { quantity: number; unitPrice: number; discount?: string }[];
}

interface Props {
  // Avisa a página que a lista de vendas mudou (ex: pedido restaurado).
  onRestored: () => void;
}

const TrashTab: React.FC<Props> = ({ onRestored }) => {
  const [orders, setOrders] = useState<TrashedOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [toDelete, setToDelete] = useState<TrashedOrder | null>(null);

  const load = () =>
    api
      .get("/orders/trash/list")
      .then((res) => setOrders(res.data))
      .catch((err) => notify.apiError(err, "Não foi possível carregar a lixeira."))
      .finally(() => setLoading(false));

  useEffect(() => {
    load();
  }, []);

  const total = (o: TrashedOrder) =>
    o.items.reduce((s, i) => s + i.quantity * applyCascadeDiscount(i.unitPrice, i.discount), 0);

  const restore = (o: TrashedOrder) => {
    setBusyId(o.id);
    api
      .post(`/orders/${o.id}/restore`)
      .then(() => {
        notify.success(`Pedido ${o.orderNumber} restaurado.`);
        setOrders((prev) => prev.filter((x) => x.id !== o.id));
        onRestored();
      })
      .catch((err) => notify.error(getErrorMessage(err, "Não foi possível restaurar o pedido.")))
      .finally(() => setBusyId(null));
  };

  const removeForever = () => {
    if (!toDelete) return;
    setBusyId(toDelete.id);
    api
      .delete(`/orders/${toDelete.id}/permanent`)
      .then(() => {
        notify.success("Pedido excluído definitivamente.");
        setOrders((prev) => prev.filter((x) => x.id !== toDelete.id));
        setToDelete(null);
      })
      .catch((err) => notify.error(getErrorMessage(err, "Não foi possível excluir o pedido.")))
      .finally(() => setBusyId(null));
  };

  return (
    <div className="orders-section">
      <div className="orders-section-header">
        <FaTrashAlt className="orders-section-icon" />
        <h2>Lixeira ({orders.length})</h2>
        <span className="text-muted">Pedidos excluídos ficam aqui até você restaurar ou apagar de vez.</span>
      </div>

      {loading ? (
        <p className="no-orders-msg">Carregando...</p>
      ) : orders.length === 0 ? (
        <p className="no-orders-msg">A lixeira está vazia.</p>
      ) : (
        <div className="table-wrap">
          <table className="orders-table">
            <thead>
              <tr>
                <th>Nº do Pedido</th>
                <th>Excluído em</th>
                <th>Cliente</th>
                <th className="hide-md">Fábrica</th>
                <th className="text-right">Total</th>
                <th className="text-center">Ações</th>
              </tr>
            </thead>
            <tbody>
              {orders.map((o) => (
                <tr key={o.id}>
                  <td><span className="order-number">{o.orderNumber}</span></td>
                  <td className="nw">{fmtDateTime(o.deletedAt)}</td>
                  <td><strong>{o.client.companyName}</strong></td>
                  <td className="hide-md">{o.factory.name}</td>
                  <td className="order-total text-right">{fmtCurrency(total(o))}</td>
                  <td className="text-center">
                    <div className="row-actions">
                      <button className="btn btn-success btn-icon-sm" onClick={() => restore(o)} disabled={busyId === o.id}>
                        <FaTrashRestore /> Restaurar
                      </button>
                      <button
                        className="btn btn-ghost btn-icon-sm"
                        onClick={() => setToDelete(o)}
                        disabled={busyId === o.id}
                        style={{ color: "var(--color-danger)" }}
                      >
                        <FaTimesCircle /> Apagar de vez
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {toDelete && (
        <ConfirmModal
          title="Apagar definitivamente"
          message={
            <>
              O pedido <strong>{toDelete.orderNumber}</strong> será apagado para sempre e não poderá mais ser restaurado.
            </>
          }
          confirmLabel="Apagar"
          confirming={busyId === toDelete.id}
          onConfirm={removeForever}
          onCancel={() => setToDelete(null)}
        />
      )}
    </div>
  );
};

export default TrashTab;
