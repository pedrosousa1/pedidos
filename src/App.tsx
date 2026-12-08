import { BrowserRouter, Routes, Route } from "react-router-dom";
import { ToastContainer } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import Login from "./pages/login/login";
import RegisterPage from "./pages/register/RegisterPage";
import OrdersPage from "./pages/orders/OrdersPage";
import Pedidos from "./pages/orders/pedidos";
import EditOrderPage from "./pages/orders/EditOrderPage";
import DashboardPage from "./pages/dasboard/dashboard";
import FactoriesPage from "./pages/factories/factoriesPage";
import NewFactoryPage from "./pages/factories/NewFactoryPage";
import EditFactoryPage from "./pages/factories/EditFactoryPage";
import ClientsPage from "./pages/clients/ClientsPage";
import FactoryDetailsPage from "./pages/factoriesDetails/FactoryDetailsPage";
import ProfilePage from "./pages/profile/ProfilePage";
import ProtectedRoute from "./components/ProtectedRoute";

function App() {
  return (
    <BrowserRouter>
      <ToastContainer
        position="top-right"
        autoClose={4000}
        newestOnTop
        closeOnClick
        pauseOnHover
        theme="colored"
      />
      <Routes>
        <Route path="/" element={<Login />} />
        <Route path="/registro" element={<RegisterPage />} />
        <Route path="/pedidos" element={<ProtectedRoute><OrdersPage /></ProtectedRoute>} />
        <Route path="/pedidos/novo" element={<ProtectedRoute><Pedidos /></ProtectedRoute>} />
        <Route path="/pedidos/:id/editar" element={<ProtectedRoute><EditOrderPage /></ProtectedRoute>} />
        <Route path="/dashboard" element={<ProtectedRoute><DashboardPage /></ProtectedRoute>} />
        <Route path="/fabricas" element={<ProtectedRoute><FactoriesPage /></ProtectedRoute>} />
        <Route path="/fabricas/novo" element={<ProtectedRoute><NewFactoryPage /></ProtectedRoute>} />
        <Route path="/fabricas/:id/editar" element={<ProtectedRoute><EditFactoryPage /></ProtectedRoute>} />
        <Route path="/factories/:id" element={<ProtectedRoute><FactoryDetailsPage /></ProtectedRoute>} />
        <Route path="/clientes" element={<ProtectedRoute><ClientsPage /></ProtectedRoute>} />
        <Route path="/perfil" element={<ProtectedRoute><ProfilePage /></ProtectedRoute>} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
