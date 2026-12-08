import { useEffect } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import {
  FaChartPie,
  FaClipboardList,
  FaIndustry,
  FaUsers,
  FaUserCircle,
  FaSignOutAlt,
} from "react-icons/fa";
import { useSeller, clearCachedSeller } from "../services/sellerCache";
import SellerAvatar from "./SellerAvatar";
import "./Sidebar.css";

function Sidebar() {
  const { seller } = useSeller();
  const navigate = useNavigate();

  // Marca a área de conteúdo (irmã do menu) como alvo do link "Pular para o conteúdo".
  useEffect(() => {
    const content = document.querySelector(".sidebar")?.nextElementSibling;
    if (content) {
      content.id = "conteudo-principal";
      content.setAttribute("tabindex", "-1");
    }
  }, []);

  const handleLogout = () => {
    clearCachedSeller();
    localStorage.removeItem("sellerId");
    localStorage.removeItem("token");
    navigate("/");
  };

  return (
    <>
    <a href="#conteudo-principal" className="skip-link">Pular para o conteúdo</a>
    <div className="sidebar">
      <div className="sidebar-header">
        {seller ? (
          <>
            <SellerAvatar name={seller.name} logo={seller.logo} />
            <h3>{seller.name}</h3>
            <span>{seller.representation || "Representação"}</span>
          </>
        ) : (
          <h3>Carregando...</h3>
        )}
      </div>

      <nav className="sidebar-nav">
        <NavLink to="/dashboard" className={({ isActive }) => isActive ? "active" : ""}>
          <span className="nav-icon"><FaChartPie /></span> Dashboard
        </NavLink>
        <NavLink to="/pedidos" className={({ isActive }) => isActive ? "active" : ""}>
          <span className="nav-icon"><FaClipboardList /></span> Pedidos
        </NavLink>
        <NavLink to="/fabricas" className={({ isActive }) => isActive ? "active" : ""}>
          <span className="nav-icon"><FaIndustry /></span> Fábricas
        </NavLink>
        <NavLink to="/clientes" className={({ isActive }) => isActive ? "active" : ""}>
          <span className="nav-icon"><FaUsers /></span> Clientes
        </NavLink>
        <NavLink to="/perfil" className={({ isActive }) => isActive ? "active" : ""}>
          <span className="nav-icon"><FaUserCircle /></span> Meu Perfil
        </NavLink>
      </nav>

      <div className="sidebar-footer">
        <button onClick={handleLogout} className="logout-button">
          <span className="nav-icon"><FaSignOutAlt /></span> Sair
        </button>
      </div>
    </div>
    </>
  );
}

export default Sidebar;
