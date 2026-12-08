import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import api from "../../services/api";
import { generateOrderPDF } from "../../utils/pdfGenerator";
import { notify, getErrorMessage } from "../../utils/notify";
import { applyCascadeDiscount } from "../../utils/discount";
import SendOrderEmailModal from "../../components/SendOrderEmailModal";
import ConfirmModal from "../../components/ConfirmModal";
import {
  FaClipboardList,
  FaFilePdf,
  FaEnvelope,
  FaPencilAlt,
  FaSearch,
  FaPlus,
  FaTrash,
  FaSortAmountDown,
  FaSortAmountUp,
} from "react-icons/fa";

interface OrderItem {
  quantity: number;
  unitPrice: number;
  product: { name: string; unitPrice: number | null };
  type?: string;
  observation?: string;
  discount?: string;
}

interface Order {
  id: number;
  orderNumber: string;
  orderSeq: number;
  createdAt: string;
  buyerName: string;
  buyerPhone?: string;
  sellerName?: string | null;
  clientObservation?: string | null;
  paymentMethod: string;
  paymentTerms?: string | null;
  items: OrderItem[];
  client: any;
  factory: any;
  seller: any;
  description?: string;
  freightType?: string;
}

const calcOrderTotal = (items: OrderItem[]) =>
  items.reduce((s, i) => s + i.quantity * applyCascadeDiscount(i.unitPrice, i.discount), 0);

const fmt = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

const fmtDate = (d: string) =>
  new Date(d).toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

const getOrderSummary = (items: OrderItem[]) =>
  items.length === 1
    ? `${items[0].quantity}x ${items[0].product.name}`
    : `${items.length} produtos (${items.reduce((s, i) => s + i.quantity, 0)} itens)`;

const getPaymentClass = (method: string) => {
  const m = method.toLowerCase();
  if (m.includes("pix")) return "pix";
  if (m.includes("boleto")) return "boleto";
  if (m.includes("cartão") || m.includes("cartao")) return "cartao";
  if (m.includes("dinheiro")) return "dinheiro";
  return "prazo";
};

const getPaymentLabel = (order: Order) =>
  order.paymentTerms ? `${order.paymentMethod} (${order.paymentTerms} dias)` : order.paymentMethod;

const normalize = (value: string) =>
  value.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").trim();

const SalesTab: React.FC = () => {
  const navigate = useNavigate();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  // "desc" = pedidos de maior número (mais recentes) primeiro.
  const [sortDir, setSortDir] = useState<"desc" | "asc">("desc");
  const [emailOrder, setEmailOrder] = useState<Order | null>(null);
  const [orderToDelete, setOrderToDelete] = useState<Order | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    api
      .get("/orders")
      .then((res) => setOrders(res.data))
      .catch((err) => {
        console.error("Erro ao buscar pedidos:", err);
        notify.apiError(err, "Não foi possível carregar os pedidos.");
      })
      .finally(() => setLoading(false));
  }, []);

  // Busca por número do pedido (ex: "12" ou "0012"), cliente, comprador ou fábrica.
  const visibleOrders = useMemo(() => {
    const term = normalize(search);
    const digits = search.replace(/\D/g, "");
    const filtered = term
      ? orders.filter(
          (o) =>
            (digits !== "" && Number(o.orderNumber) === Number(digits)) ||
            normalize(o.orderNumber).includes(term) ||
            normalize(o.client?.companyName || "").includes(term) ||
            normalize(o.buyerName || "").includes(term) ||
            normalize(o.factory?.name || "").includes(term)
        )
      : orders;

    return [...filtered].sort((a, b) =>
      sortDir === "desc" ? b.orderSeq - a.orderSeq || b.id - a.id : a.orderSeq - b.orderSeq || a.id - b.id
    );
  }, [orders, search, sortDir]);

  const handleViewPDF = (order: Order) => {
    generateOrderPDF({
      orderNumber: order.orderNumber,
      date: new Date(order.createdAt).toLocaleDateString("pt-BR"),
      client: order.client,
      seller: order.seller,
      factory: order.factory,
      cart: order.items.map((i) => ({
        product: i.product as any,
        type: i.type,
        observation: i.observation,
        discount: i.discount,
        quantity: i.quantity,
        unitPrice: i.unitPrice,
      })),
      buyerName: order.buyerName,
      buyerPhone: order.buyerPhone,
      sellerName: order.sellerName || "",
      clientObservation: order.clientObservation || "",
      paymentMethod: order.paymentMethod,
      paymentTerms: order.paymentTerms || "",
      freightType: order.freightType,
      description: order.description || "",
      total: calcOrderTotal(order.items),
    });
  };

  const handleDelete = () => {
    if (!orderToDelete) return;
    setDeleting(true);
    api
      .delete(`/orders/${orderToDelete.id}`)
      .then(() => {
        notify.success(`Pedido ${orderToDelete.orderNumber} excluído com sucesso.`);
        setOrders((prev) => prev.filter((o) => o.id !== orderToDelete.id));
        setOrderToDelete(null);
      })
      .catch((err) => {
        console.error("Erro ao excluir pedido:", err);
        notify.error(getErrorMessage(err, "Não foi possível excluir o pedido."));
      })
      .finally(() => setDeleting(false));
  };

  return (
    <div className="orders-section">
      <div className="orders-section-header">
        <FaClipboardList className="orders-section-icon" />
        <h2>Vendas ({orders.length})</h2>
        <div className="orders-toolbar-actions">
          <div className="order-search-bar">
            <FaSearch className="order-search-icon" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por nº, cliente, comprador ou fábrica..."
              aria-label="Buscar pedido"
            />
          </div>
          <button className="btn btn-success" onClick={() => navigate("/pedidos/novo")}>
            <FaPlus /> Novo Pedido
          </button>
        </div>
      </div>

      {loading ? (
        <p className="no-orders-msg">Carregando pedidos...</p>
      ) : orders.length === 0 ? (
        <p className="no-orders-msg">Nenhum pedido cadastrado ainda. Clique em "Novo Pedido" para começar.</p>
      ) : visibleOrders.length === 0 ? (
        <p className="no-orders-msg">Nenhum pedido encontrado para essa busca.</p>
      ) : (
        <div style={{ overflowX: "auto" }}>
          <table className="orders-table">
            <thead>
              <tr>
                <th>
                  <button
                    type="button"
                    className="sort-header-btn"
                    onClick={() => setSortDir((d) => (d === "desc" ? "asc" : "desc"))}
                    title={sortDir === "desc" ? "Do maior para o menor (clique para inverter)" : "Do menor para o maior (clique para inverter)"}
                  >
                    Nº do Pedido {sortDir === "desc" ? <FaSortAmountDown /> : <FaSortAmountUp />}
                  </button>
                </th>
                <th>Data</th>
                <th>Cliente</th>
                <th>Comprador</th>
                <th>Fábrica</th>
                <th>Produtos</th>
                <th>Pagamento</th>
                <th>Total</th>
                <th style={{ textAlign: "center" }}>Ações</th>
              </tr>
            </thead>
            <tbody>
              {visibleOrders.map((o) => (
                <tr key={o.id}>
                  <td><span className="order-number">{o.orderNumber}</span></td>
                  <td>{fmtDate(o.createdAt)}</td>
                  <td><strong>{o.client?.companyName}</strong></td>
                  <td>{o.buyerName || "—"}</td>
                  <td>{o.factory?.name}</td>
                  <td>{getOrderSummary(o.items)}</td>
                  <td>
                    <span className={`payment-badge ${getPaymentClass(o.paymentMethod)}`}>
                      {getPaymentLabel(o)}
                    </span>
                  </td>
                  <td className="order-total">{fmt(calcOrderTotal(o.items))}</td>
                  <td style={{ textAlign: "center" }}>
                    <div style={{ display: "inline-flex", gap: "8px" }}>
                      <button
                        className="btn btn-ghost btn-icon-sm"
                        onClick={() => navigate(`/pedidos/${o.id}/editar`)}
                        title="Editar pedido"
                      >
                        <FaPencilAlt /> Editar
                      </button>
                      <button className="btn btn-ghost btn-icon-sm" onClick={() => handleViewPDF(o)} title="Ver PDF">
                        <FaFilePdf /> PDF
                      </button>
                      <button className="btn btn-ghost btn-icon-sm" onClick={() => setEmailOrder(o)} title="Enviar por e-mail">
                        <FaEnvelope /> E-mail
                      </button>
                      <button
                        className="btn btn-ghost btn-icon-sm"
                        onClick={() => setOrderToDelete(o)}
                        title="Excluir pedido"
                        style={{ color: "var(--color-danger)" }}
                      >
                        <FaTrash /> Excluir
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {emailOrder && (
        <SendOrderEmailModal
          orderId={emailOrder.id}
          orderNumber={emailOrder.orderNumber}
          clientEmail={emailOrder.client?.email}
          clientName={emailOrder.client?.companyName || "Cliente"}
          factoryEmail={emailOrder.factory?.email}
          factoryName={emailOrder.factory?.name || "Fábrica"}
          onClose={() => setEmailOrder(null)}
        />
      )}

      {orderToDelete && (
        <ConfirmModal
          title="Excluir Pedido"
          message={
            <>
              Tem certeza que deseja excluir o pedido <strong>{orderToDelete.orderNumber}</strong> de{" "}
              <strong>{orderToDelete.client?.companyName}</strong>? Esta ação não pode ser desfeita e o número
              do pedido não será reaproveitado.
            </>
          }
          confirmLabel="Excluir"
          confirming={deleting}
          onConfirm={handleDelete}
          onCancel={() => setOrderToDelete(null)}
        />
      )}
    </div>
  );
};

export default SalesTab;
