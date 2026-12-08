import React from "react";
import { useSearchParams } from "react-router-dom";
import Sidebar from "../../components/Sidebar";
import SalesTab from "./SalesTab";
import CommissionsTab from "./CommissionsTab";
import { FaClipboardList, FaShoppingCart, FaPercent } from "react-icons/fa";
import "../dasboard/Dashboard.css";
import "./Pedidos.css";
import "./OrdersTabs.css";

type TabKey = "vendas" | "comissoes";

/**
 * Página "Pedidos" com duas abas:
 *  - Vendas: todos os pedidos, com novo pedido, editar e excluir.
 *  - Comissões: percentual de comissão por fábrica e quanto isso rende.
 * A aba ativa fica na URL (?aba=comissoes), então sobrevive a recarregar a página.
 */
const OrdersPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const tab: TabKey = searchParams.get("aba") === "comissoes" ? "comissoes" : "vendas";

  const changeTab = (next: TabKey) => {
    setSearchParams(next === "vendas" ? {} : { aba: next }, { replace: true });
  };

  return (
    <div className="orders-container">
      <Sidebar />
      <div className="orders-content" style={{ padding: "2.5rem" }}>
        <div className="page-header">
          <div>
            <h1><FaClipboardList className="page-title-icon" /> Pedidos</h1>
            <p>Acompanhe suas vendas e as comissões de cada fábrica</p>
          </div>
        </div>

        <div className="orders-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={tab === "vendas"}
            className={`orders-tab ${tab === "vendas" ? "active" : ""}`}
            onClick={() => changeTab("vendas")}
          >
            <FaShoppingCart /> Vendas
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "comissoes"}
            className={`orders-tab ${tab === "comissoes" ? "active" : ""}`}
            onClick={() => changeTab("comissoes")}
          >
            <FaPercent /> Comissões
          </button>
        </div>

        {tab === "vendas" ? <SalesTab /> : <CommissionsTab />}
      </div>
    </div>
  );
};

export default OrdersPage;
