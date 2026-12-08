import React, { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  ArcElement,
  Tooltip,
  Legend,
} from "chart.js";
import { Bar, Doughnut } from "react-chartjs-2";
import api from "../../services/api";
import Sidebar from "../../components/Sidebar";
import { notify, getErrorMessage } from "../../utils/notify";
import { applyCascadeDiscount } from "../../utils/discount";
import { fmtCurrency, fmtDateTime, monthLabel, daysBetween } from "../../utils/format";
import { useSeller, setCachedSeller } from "../../services/sellerCache";
import { maskCurrency } from "../../utils/masks";
import {
  FaChartPie,
  FaCalendarDay,
  FaCalendarAlt,
  FaChartLine,
  FaBoxes,
  FaClipboardList,
  FaBullseye,
  FaPencilAlt,
  FaCheck,
  FaTimes,
  FaExclamationTriangle,
} from "react-icons/fa";
import "./Dashboard.css";
import "../orders/Features.css";

ChartJS.register(CategoryScale, LinearScale, BarElement, ArcElement, Tooltip, Legend);

interface OrderItem {
  quantity: number;
  unitPrice: number;
  discount?: string;
}

interface Order {
  id: number;
  orderNumber: string;
  createdAt: string;
  items: OrderItem[];
  client: { id: number; companyName: string };
  factory: { id: number; name: string };
}

interface Installment {
  amount: number;
  dueDate: string;
  paidAt: string | null;
}

const PALETTE = ["#2563eb", "#16a34a", "#f59e0b", "#dc2626", "#7c3aed", "#0891b2", "#db2777", "#65a30d", "#ea580c", "#475569"];

const orderTotal = (items: OrderItem[]) =>
  items.reduce((s, i) => s + i.quantity * applyCascadeDiscount(i.unitPrice, i.discount), 0);

const DashboardPage: React.FC = () => {
  const navigate = useNavigate();
  const { seller } = useSeller();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [installments, setInstallments] = useState<Installment[]>([]);
  const [editingGoal, setEditingGoal] = useState(false);
  const [goalInput, setGoalInput] = useState("");
  const [savingGoal, setSavingGoal] = useState(false);

  useEffect(() => {
    api
      .get("/orders")
      .then((res) => setOrders(res.data))
      .catch((err) => {
        console.error("Erro ao buscar pedidos:", err);
        notify.apiError(err, "Não foi possível carregar os pedidos.");
      })
      .finally(() => setLoading(false));

    api
      .get("/receivables")
      .then((res) => setInstallments(res.data))
      .catch((err) => console.error("Erro ao buscar contas a receber:", err));
  }, []);

  const data = useMemo(() => {
    const now = new Date();
    let day = 0, month = 0, year = 0;
    // Últimos 12 meses (do mais antigo ao atual).
    const months = Array.from({ length: 12 }, (_, k) => {
      const d = new Date(now.getFullYear(), now.getMonth() - (11 - k), 1);
      return { year: d.getFullYear(), month: d.getMonth(), total: 0 };
    });
    const byFactory = new Map<string, number>();
    const byClient = new Map<string, number>();

    orders.forEach((o) => {
      const total = orderTotal(o.items);
      const d = new Date(o.createdAt);
      const slot = months.find((m) => m.year === d.getFullYear() && m.month === d.getMonth());
      if (slot) slot.total += total;
      if (d.getFullYear() === now.getFullYear()) {
        year += total;
        byFactory.set(o.factory.name, (byFactory.get(o.factory.name) || 0) + total);
        byClient.set(o.client.companyName, (byClient.get(o.client.companyName) || 0) + total);
        if (d.getMonth() === now.getMonth()) {
          month += total;
          if (d.getDate() === now.getDate()) day += total;
        }
      }
    });

    const sorted = (m: Map<string, number>, limit: number) =>
      Array.from(m.entries()).sort((a, b) => b[1] - a[1]).slice(0, limit);

    return { day, month, year, months, factories: sorted(byFactory, 8), clients: sorted(byClient, 8) };
  }, [orders]);

  const receivableAlert = useMemo(() => {
    const now = new Date();
    let overdue = 0, overdueSum = 0;
    installments.forEach((i) => {
      if (!i.paidAt && daysBetween(now, new Date(i.dueDate)) < 0) {
        overdue++;
        overdueSum += i.amount;
      }
    });
    return { overdue, overdueSum };
  }, [installments]);

  const goal = seller?.monthlyGoal ?? null;
  const goalPct = goal ? Math.min(100, (data.month / goal) * 100) : 0;

  const startEditGoal = () => {
    setGoalInput(goal ? maskCurrency(goal) : "");
    setEditingGoal(true);
  };

  const saveGoal = () => {
    const value = goalInput.trim() === "" ? null : parseFloat(goalInput.replace(/\./g, "").replace(",", "."));
    if (value !== null && !Number.isFinite(value)) {
      notify.warning("Informe um valor válido para a meta.");
      return;
    }
    setSavingGoal(true);
    api
      .patch("/auth/me/goal", { monthlyGoal: value })
      .then((res) => {
        if (seller) setCachedSeller({ ...seller, monthlyGoal: res.data.monthlyGoal });
        setEditingGoal(false);
        notify.success(value ? "Meta mensal salva." : "Meta mensal removida.");
      })
      .catch((err) => notify.error(getErrorMessage(err, "Não foi possível salvar a meta.")))
      .finally(() => setSavingGoal(false));
  };

  const compactBRL = (v: number) =>
    v >= 1000 ? `R$ ${(v / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mil` : fmtCurrency(v);

  const commonTooltip = { callbacks: { label: (ctx: any) => ` ${fmtCurrency(ctx.parsed.y ?? ctx.parsed.x ?? ctx.parsed)}` } };

  const recent = orders.slice(0, 6);

  return (
    <div className="dashboard-container">
      <Sidebar />
      <div className="dashboard-content">
        <h1 className="dash-title"><FaChartPie className="dash-title-icon" /> Dashboard</h1>

        {receivableAlert.overdue > 0 && (
          <div className="alert-banner alert-danger" role="status">
            <FaExclamationTriangle />
            <div style={{ flex: 1 }}>
              <strong>{receivableAlert.overdue} parcela(s) vencida(s)</strong> somando {fmtCurrency(receivableAlert.overdueSum)}.
            </div>
            <Link to="/pedidos?aba=receber" className="btn btn-ghost btn-icon-sm">Ver contas a receber</Link>
          </div>
        )}

        {/* Cards de vendas */}
        <div className="sales-cards">
          <div className="sales-card">
            <div className="sales-card-icon"><FaCalendarDay /></div>
            <div className="sales-card-label">Vendas de Hoje</div>
            <div className="sales-card-value">{fmtCurrency(data.day)}</div>
          </div>
          <div className="sales-card">
            <div className="sales-card-icon"><FaCalendarAlt /></div>
            <div className="sales-card-label">Vendas do Mês</div>
            <div className="sales-card-value">{fmtCurrency(data.month)}</div>
          </div>
          <div className="sales-card">
            <div className="sales-card-icon"><FaChartLine /></div>
            <div className="sales-card-label">Vendas do Ano</div>
            <div className="sales-card-value">{fmtCurrency(data.year)}</div>
          </div>
          <div className="sales-card">
            <div className="sales-card-icon"><FaBoxes /></div>
            <div className="sales-card-label">Total de Pedidos</div>
            <div className="sales-card-value">{orders.length}</div>
          </div>
        </div>

        {/* Meta mensal */}
        <div className="chart-card" style={{ marginBottom: "1.25rem" }}>
          <div className="chart-title"><FaBullseye /> Meta do mês</div>
          {editingGoal ? (
            <div className="goal-edit">
              <input
                type="text"
                inputMode="decimal"
                autoFocus
                value={goalInput}
                placeholder="Ex: 50.000,00"
                aria-label="Meta mensal em reais"
                onChange={(e) => setGoalInput(maskCurrency(e.target.value))}
                onKeyDown={(e) => { if (e.key === "Enter") saveGoal(); }}
              />
              <button className="btn btn-success btn-icon-square" onClick={saveGoal} disabled={savingGoal} aria-label="Salvar meta" title="Salvar meta"><FaCheck /></button>
              <button className="btn btn-ghost btn-icon-square" onClick={() => setEditingGoal(false)} aria-label="Cancelar" title="Cancelar"><FaTimes /></button>
            </div>
          ) : goal ? (
            <>
              <div className="row" style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
                <span>
                  <strong>{fmtCurrency(data.month)}</strong> de {fmtCurrency(goal)}
                </span>
                <span className="text-muted">
                  {data.month >= goal ? "Meta batida! 🎉" : `Faltam ${fmtCurrency(goal - data.month)}`}
                </span>
              </div>
              <div className="progress" style={{ margin: "10px 0" }} role="progressbar" aria-valuenow={Math.round(goalPct)} aria-valuemin={0} aria-valuemax={100}>
                <div className="progress-bar" style={{ width: `${goalPct}%` }} />
              </div>
              <button className="btn btn-ghost btn-icon-sm" onClick={startEditGoal}><FaPencilAlt /> Alterar meta</button>
            </>
          ) : (
            <>
              <p className="text-muted" style={{ marginBottom: 10 }}>Defina quanto quer vender por mês e acompanhe o progresso aqui.</p>
              <button className="btn btn-primary btn-icon-sm" onClick={startEditGoal}><FaBullseye /> Definir meta mensal</button>
            </>
          )}
        </div>

        {/* Gráficos */}
        {!loading && orders.length > 0 && (
          <div className="charts-grid">
            <div className="chart-card chart-wide">
              <div className="chart-title">Vendas por mês (últimos 12 meses)</div>
              <div className="chart-box">
                <Bar
                  data={{
                    labels: data.months.map((m) => monthLabel(m.year, m.month)),
                    datasets: [{
                      label: "Vendas",
                      data: data.months.map((m) => Math.round(m.total * 100) / 100),
                      backgroundColor: data.months.map((_, i) => (i === data.months.length - 1 ? "#2563eb" : "#93b4f5")),
                      borderRadius: 6,
                    }],
                  }}
                  options={{
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: { legend: { display: false }, tooltip: commonTooltip },
                    scales: { y: { beginAtZero: true, ticks: { callback: (v) => compactBRL(Number(v)) } }, x: { grid: { display: false } } },
                  }}
                />
              </div>
            </div>

            <div className="chart-card">
              <div className="chart-title">Vendas por fábrica (este ano)</div>
              <div className="chart-box">
                {data.factories.length === 0 ? (
                  <p className="text-muted">Sem vendas neste ano.</p>
                ) : (
                  <Doughnut
                    data={{
                      labels: data.factories.map(([name]) => name),
                      datasets: [{ data: data.factories.map(([, v]) => Math.round(v * 100) / 100), backgroundColor: PALETTE, borderWidth: 2 }],
                    }}
                    options={{
                      responsive: true,
                      maintainAspectRatio: false,
                      plugins: {
                        legend: { position: "right", labels: { boxWidth: 12 } },
                        tooltip: { callbacks: { label: (ctx: any) => ` ${ctx.label}: ${fmtCurrency(ctx.parsed)}` } },
                      },
                    }}
                  />
                )}
              </div>
            </div>

            <div className="chart-card">
              <div className="chart-title">Ranking de clientes (este ano)</div>
              <div className="chart-box">
                {data.clients.length === 0 ? (
                  <p className="text-muted">Sem vendas neste ano.</p>
                ) : (
                  <Bar
                    data={{
                      labels: data.clients.map(([name]) => (name.length > 22 ? `${name.slice(0, 21)}…` : name)),
                      datasets: [{
                        label: "Compras",
                        data: data.clients.map(([, v]) => Math.round(v * 100) / 100),
                        backgroundColor: "#16a34a",
                        borderRadius: 6,
                      }],
                    }}
                    options={{
                      indexAxis: "y",
                      responsive: true,
                      maintainAspectRatio: false,
                      plugins: { legend: { display: false }, tooltip: { callbacks: { label: (ctx: any) => ` ${fmtCurrency(ctx.parsed.x)}` } } },
                      scales: { x: { beginAtZero: true, ticks: { callback: (v) => compactBRL(Number(v)) } }, y: { grid: { display: false } } },
                    }}
                  />
                )}
              </div>
            </div>
          </div>
        )}

        {/* Pedidos recentes */}
        <div className="orders-section">
          <div className="orders-section-header">
            <FaClipboardList className="orders-section-icon" />
            <h2>Pedidos Recentes</h2>
            <Link to="/pedidos" className="btn btn-ghost btn-icon-sm">Ver todos</Link>
          </div>

          {loading ? (
            <p className="no-orders-msg">Carregando pedidos...</p>
          ) : recent.length === 0 ? (
            <p className="no-orders-msg">Nenhum pedido cadastrado ainda.</p>
          ) : (
            <div className="table-wrap">
              <table className="orders-table">
                <thead>
                  <tr>
                    <th>Nº</th>
                    <th>Data</th>
                    <th>Cliente</th>
                    <th className="hide-md">Fábrica</th>
                    <th className="text-right">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {recent.map((o) => (
                    <tr key={o.id} style={{ cursor: "pointer" }} onClick={() => navigate(`/pedidos/${o.id}/editar`)}>
                      <td><span className="order-number">{o.orderNumber}</span></td>
                      <td className="nw">{fmtDateTime(o.createdAt)}</td>
                      <td><strong>{o.client.companyName}</strong></td>
                      <td className="hide-md">{o.factory.name}</td>
                      <td className="order-total text-right">{fmtCurrency(orderTotal(o.items))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default DashboardPage;
