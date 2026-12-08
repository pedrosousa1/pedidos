import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import api from "../../services/api";
import Sidebar from "../../components/Sidebar";
import SalesTab from "./SalesTab";
import CommissionsTab from "./CommissionsTab";
import ReceivablesTab, { Installment, installmentStatus } from "./ReceivablesTab";
import TrashTab from "./TrashTab";
import { fmtCurrency } from "../../utils/format";
import { FaClipboardList, FaShoppingCart, FaPercent, FaMoneyBillWave, FaTrashAlt, FaExclamationTriangle } from "react-icons/fa";
import "../dasboard/Dashboard.css";
import "./Pedidos.css";
import "./OrdersTabs.css";
import "./Features.css";

type TabKey = "vendas" | "receber" | "comissoes" | "lixeira";
const TABS: TabKey[] = ["vendas", "receber", "comissoes", "lixeira"];

/**
 * Página "Pedidos" com abas:
 *  - Vendas: todos os pedidos (novo, editar, excluir, PDF, e-mail, WhatsApp).
 *  - A Receber: parcelas de boleto/prazo com vencimento e baixa.
 *  - Comissões: percentual por fábrica e comissão recebida/pendente.
 *  - Lixeira: pedidos excluídos, que podem ser restaurados.
 * A aba ativa fica na URL (?aba=comissoes), então sobrevive a recarregar a página.
 */
const OrdersPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const param = searchParams.get("aba") as TabKey | null;
  const tab: TabKey = param && TABS.includes(param) ? param : "vendas";

  const [installments, setInstallments] = useState<Installment[]>([]);
  const [loadingInst, setLoadingInst] = useState(true);
  // Muda quando a lista de vendas precisa recarregar (ex: pedido restaurado).
  const [salesVersion, setSalesVersion] = useState(0);

  const loadInstallments = useCallback(() => {
    return api
      .get("/receivables")
      .then((res) => setInstallments(res.data))
      .catch((err) => console.error("Erro ao buscar contas a receber:", err))
      .finally(() => setLoadingInst(false));
  }, []);

  useEffect(() => {
    loadInstallments();
  }, [loadInstallments]);

  const changeTab = (next: TabKey) => {
    setSearchParams(next === "vendas" ? {} : { aba: next }, { replace: true });
  };

  // Aviso de boletos: vencidos e que vencem nos próximos 7 dias.
  const alert = useMemo(() => {
    const now = new Date();
    let overdue = 0, overdueSum = 0, soon = 0, soonSum = 0;
    installments.forEach((i) => {
      const st = installmentStatus(i, now);
      if (st === "overdue") { overdue++; overdueSum += i.amount; }
      if (st === "soon") { soon++; soonSum += i.amount; }
    });
    return { overdue, overdueSum, soon, soonSum };
  }, [installments]);

  const tabButton = (key: TabKey, label: string, icon: React.ReactNode, badge?: number) => (
    <button
      type="button"
      role="tab"
      aria-selected={tab === key}
      className={`orders-tab ${tab === key ? "active" : ""}`}
      onClick={() => changeTab(key)}
    >
      {icon} {label}
      {!!badge && badge > 0 && <span className="badge badge-danger" style={{ marginLeft: 4 }}>{badge}</span>}
    </button>
  );

  return (
    <div className="orders-container">
      <Sidebar />
      <div className="orders-content" style={{ padding: "2rem" }}>
        <div className="page-header">
          <div>
            <h1><FaClipboardList className="page-title-icon" /> Pedidos</h1>
            <p>Vendas, contas a receber e comissões em um só lugar</p>
          </div>
        </div>

        {(alert.overdue > 0 || alert.soon > 0) && tab !== "receber" && (
          <div className={`alert-banner ${alert.overdue > 0 ? "alert-danger" : "alert-warning"}`} role="status">
            <FaExclamationTriangle />
            <div style={{ flex: 1 }}>
              {alert.overdue > 0 && (
                <div><strong>{alert.overdue} parcela(s) vencida(s)</strong> somando {fmtCurrency(alert.overdueSum)}.</div>
              )}
              {alert.soon > 0 && (
                <div>{alert.soon} parcela(s) vencem nos próximos 7 dias ({fmtCurrency(alert.soonSum)}).</div>
              )}
            </div>
            <button type="button" className="btn btn-ghost btn-icon-sm" onClick={() => changeTab("receber")}>
              Ver contas a receber
            </button>
          </div>
        )}

        <div className="orders-tabs" role="tablist">
          {tabButton("vendas", "Vendas", <FaShoppingCart />)}
          {tabButton("receber", "A Receber", <FaMoneyBillWave />, alert.overdue)}
          {tabButton("comissoes", "Comissões", <FaPercent />)}
          {tabButton("lixeira", "Lixeira", <FaTrashAlt />)}
        </div>

        {tab === "vendas" && <SalesTab key={salesVersion} onChanged={loadInstallments} />}
        {tab === "receber" && (
          <ReceivablesTab installments={installments} loading={loadingInst} onChanged={loadInstallments} />
        )}
        {tab === "comissoes" && <CommissionsTab />}
        {tab === "lixeira" && (
          <TrashTab
            onRestored={() => {
              setSalesVersion((v) => v + 1);
              loadInstallments();
            }}
          />
        )}
      </div>
    </div>
  );
};

export default OrdersPage;
