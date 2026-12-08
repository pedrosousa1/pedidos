import React, { useEffect, useState } from "react";
import axios from "axios";
import api from "../../services/api";
import Sidebar from "../../components/Sidebar";
import ToggleSwitch from "../../components/ToggleSwitch";
import ConfirmModal from "../../components/ConfirmModal";
import { maskCNPJ, maskPhone, maskStateInscr, maskCEP, validateCNPJ } from "../../utils/masks";
import { lookupCNPJ } from "../../services/cnpjLookup";
import { notify, getErrorMessage } from "../../utils/notify";
import {
  FaUsers,
  FaPlus,
  FaBuilding,
  FaEnvelope,
  FaPhone,
  FaMapMarkerAlt,
  FaTimes,
  FaCheck,
  FaSpinner,
  FaCheckCircle,
  FaTrash,
  FaPencilAlt,
  FaSearch,
  FaHistory,
  FaFileExcel,
  FaClock,
} from "react-icons/fa";
import { downloadCSV } from "../../utils/csv";
import { fmtCurrency, fmtDate, daysBetween } from "../../utils/format";
import "../orders/Features.css";
import "./Clients.css";

interface Client {
  id: number;
  companyName: string;
  cnpj: string;
  stateInscr: string;
  email: string;
  address: string;
  phone: string;
  active: boolean;
  observation?: string | null;
}

interface ClientStats {
  clientId: number;
  ordersCount: number;
  totalSpent: number;
  averageTicket: number;
  lastOrderAt: string;
}

interface HistoryOrder {
  id: number;
  orderNumber: string;
  createdAt: string;
  paymentMethod: string;
  factoryName: string;
  total: number;
}

const STALE_KEY = "clientStaleDays";
const readStaleDays = () => {
  try {
    const n = Number(localStorage.getItem(STALE_KEY));
    return Number.isFinite(n) && n > 0 ? n : 30;
  } catch {
    return 30;
  }
};

interface NewClient {
  companyName: string;
  cnpj: string;
  stateInscr: string;
  email: string;
  address: string;
  phone: string;
  observation: string;
}

type EditableClient = NewClient;

interface AddressForm {
  cep: string;
  street: string;
  number: string;
  neighborhood: string;
  city: string;
  state: string;
  complement?: string;
}

interface ViaCEPResponse {
  cep: string;
  logradouro: string;
  complemento: string;
  bairro: string;
  localidade: string;
  uf: string;
  erro?: boolean;
}

const ClientsPage: React.FC = () => {
  const [clients, setClients] = useState<Client[]>([]);
  const [showModal, setShowModal] = useState(false);
  const [newClient, setNewClient] = useState<NewClient>({
    companyName: "",
    cnpj: "",
    stateInscr: "",
    email: "",
    address: "",
    phone: "",
    observation: "",
  });

  const [addressForm, setAddressForm] = useState<AddressForm>({
    cep: "",
    street: "",
    number: "",
    neighborhood: "",
    city: "",
    state: "",
    complement: "",
  });

  const [isLoadingCEP, setIsLoadingCEP] = useState(false);
  const [isLoadingCNPJ, setIsLoadingCNPJ] = useState(false);
  const [cnpjAutoFilled, setCnpjAutoFilled] = useState(false);

  const [clientSearch, setClientSearch] = useState("");
  const [stats, setStats] = useState<Record<number, ClientStats>>({});
  // Cliente é considerado "parado" se não compra há mais que este número de dias.
  const [staleDays, setStaleDays] = useState<number>(readStaleDays);
  const [onlyStale, setOnlyStale] = useState(false);
  const [historyClient, setHistoryClient] = useState<Client | null>(null);
  const [history, setHistory] = useState<HistoryOrder[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [clientToDelete, setClientToDelete] = useState<Client | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [editingClient, setEditingClient] = useState<Client | null>(null);
  const [editForm, setEditForm] = useState<EditableClient>({
    companyName: "",
    cnpj: "",
    stateInscr: "",
    email: "",
    address: "",
    phone: "",
    observation: "",
  });
  const [savingEdit, setSavingEdit] = useState(false);

  const fetchClients = () => {
    api
      .get("/clients")
      .then((res) => setClients(res.data))
      .catch((err) => {
        console.error("Erro ao buscar clientes:", err);
        notify.apiError(err, "Não foi possível carregar a lista de clientes.");
      });
  };

  useEffect(() => {
    fetchClients();
    api
      .get("/clients/stats")
      .then((res) => setStats(Object.fromEntries((res.data as ClientStats[]).map((st) => [st.clientId, st]))))
      .catch((err) => console.error("Erro ao buscar estatísticas dos clientes:", err));
  }, []);

  const changeStaleDays = (value: string) => {
    const n = Math.max(1, Math.floor(Number(value) || 1));
    setStaleDays(n);
    try {
      localStorage.setItem(STALE_KEY, String(n));
    } catch {
      // sem armazenamento: vale só nesta sessão
    }
  };

  // Dias desde a última compra (null = nunca comprou).
  const daysSinceLastOrder = (clientId: number) => {
    const st = stats[clientId];
    return st ? daysBetween(new Date(st.lastOrderAt), new Date()) : null;
  };

  const isStale = (c: Client) => {
    if (!c.active) return false;
    const d = daysSinceLastOrder(c.id);
    return d === null || d > staleDays;
  };

  const openHistory = (client: Client) => {
    setHistoryClient(client);
    setHistory([]);
    setLoadingHistory(true);
    api
      .get(`/clients/${client.id}/history`)
      .then((res) => setHistory(res.data))
      .catch((err) => notify.apiError(err, "Não foi possível carregar o histórico do cliente."))
      .finally(() => setLoadingHistory(false));
  };

  const exportClients = () =>
    downloadCSV(
      "clientes",
      ["Cliente", "CNPJ", "Inscrição Estadual", "E-mail", "Telefone", "Endereço", "Situação", "Pedidos", "Total comprado", "Ticket médio", "Última compra"],
      clients.map((c) => {
        const st = stats[c.id];
        return [
          c.companyName,
          c.cnpj,
          c.stateInscr,
          c.email,
          c.phone,
          c.address,
          c.active ? "Ativo" : "Inativo",
          st?.ordersCount ?? 0,
          st?.totalSpent ?? 0,
          st?.averageTicket ?? 0,
          st ? fmtDate(st.lastOrderAt) : "",
        ];
      })
    );

  const handleToggleActive = (client: Client, nextActive: boolean) => {
    // Atualização otimista para resposta visual imediata
    setClients((prev) =>
      prev.map((c) => (c.id === client.id ? { ...c, active: nextActive } : c))
    );

    api
      .patch(`/clients/${client.id}/status`, { active: nextActive })
      .catch((err) => {
        console.error("Erro ao atualizar status do cliente:", err);
        notify.apiError(err, "Não foi possível atualizar o status do cliente. Tente novamente.");
        setClients((prev) =>
          prev.map((c) => (c.id === client.id ? { ...c, active: client.active } : c))
        );
      });
  };

  const handleOpenEdit = (client: Client) => {
    setEditingClient(client);
    setEditForm({
      companyName: client.companyName,
      cnpj: client.cnpj,
      stateInscr: client.stateInscr,
      email: client.email,
      address: client.address,
      phone: client.phone,
      observation: client.observation || "",
    });
  };

  const handleEditChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    let { name, value } = e.target;
    if (name === "phone") value = maskPhone(value);
    if (name === "stateInscr") value = maskStateInscr(value);
    if (name === "cnpj") value = maskCNPJ(value);

    setEditForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleEditSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingClient) return;

    if (!validateCNPJ(editForm.cnpj)) {
      notify.warning("CNPJ inválido!");
      return;
    }
    if (!editForm.companyName.trim() || !editForm.email.trim() || !editForm.phone.trim() || !editForm.address.trim()) {
      notify.warning("Nome, e-mail, telefone e endereço são obrigatórios.");
      return;
    }

    setSavingEdit(true);
    api
      .put(`/clients/${editingClient.id}`, editForm)
      .then(() => {
        notify.success("Cliente atualizado com sucesso!");
        setEditingClient(null);
        fetchClients();
      })
      .catch((err) => {
        console.error("Erro ao atualizar cliente:", err);
        notify.apiError(err, "Erro ao atualizar cliente.");
      })
      .finally(() => setSavingEdit(false));
  };

  const handleDeleteClient = () => {
    if (!clientToDelete) return;
    setDeleting(true);
    api
      .delete(`/clients/${clientToDelete.id}`)
      .then(() => {
        notify.success("Cliente excluído com sucesso.");
        setClients((prev) => prev.filter((c) => c.id !== clientToDelete.id));
        setClientToDelete(null);
      })
      .catch((err) => {
        console.error("Erro ao excluir cliente:", err);
        notify.error(getErrorMessage(err, "Não foi possível excluir o cliente."));
      })
      .finally(() => setDeleting(false));
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    let { name, value } = e.target;
    if (name === "phone") value = maskPhone(value);
    if (name === "stateInscr") value = maskStateInscr(value);

    setNewClient((prev) => ({ ...prev, [name]: value }));
  };

  const handleCNPJChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const rawCNPJ = e.target.value.replace(/\D/g, "");
    const formattedCNPJ = maskCNPJ(e.target.value);

    setNewClient((prev) => ({ ...prev, cnpj: formattedCNPJ }));
    setCnpjAutoFilled(false);

    if (rawCNPJ.length === 14) {
      if (!validateCNPJ(rawCNPJ)) {
        notify.warning("CNPJ inválido! Verifique os números digitados.");
        return;
      }

      setIsLoadingCNPJ(true);
      try {
        const data = await lookupCNPJ(rawCNPJ);

        setNewClient((prev) => ({
          ...prev,
          companyName: data.nomeFantasia || prev.companyName,
        }));

        setAddressForm((prev) => ({
          ...prev,
          cep: data.cep ? maskCEP(data.cep) : prev.cep,
          street: data.logradouro || prev.street,
          number: data.numero || prev.number,
          complement: data.complemento || prev.complement,
          neighborhood: data.bairro || prev.neighborhood,
          city: data.cidade || prev.city,
          state: data.estado || prev.state,
        }));

        setCnpjAutoFilled(true);
      } catch (error) {
        console.error("Erro ao consultar CNPJ:", error);
        notify.warning(
          "Não foi possível localizar este CNPJ na base da Receita Federal. Preencha os dados manualmente."
        );
      } finally {
        setIsLoadingCNPJ(false);
      }
    }
  };

  const handleAddressChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setAddressForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleCEPChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const rawCEP = e.target.value.replace(/\D/g, "");
    const formattedCEP = maskCEP(e.target.value);

    setAddressForm((prev) => ({ ...prev, cep: formattedCEP }));

    if (rawCEP.length === 8) {
      setIsLoadingCEP(true);
      try {
        const response = await axios.get<ViaCEPResponse>(
          `https://viacep.com.br/ws/${rawCEP}/json/`
        );

        if (response.data && !response.data.erro) {
          setAddressForm((prev) => ({
            ...prev,
            street: response.data.logradouro || "",
            neighborhood: response.data.bairro || "",
            city: response.data.localidade || "",
            state: response.data.uf || "",
          }));
        } else {
          notify.warning("CEP não encontrado!");
        }
      } catch (error) {
        console.error("Erro ao buscar CEP:", error);
        notify.warning("Erro ao buscar informações do CEP!");
      } finally {
        setIsLoadingCEP(false);
      }
    }
  };

  const buildFullAddress = () => {
    const { street, number, neighborhood, city, state, cep, complement } =
      addressForm;
    let fullAddress = "";

    if (street) fullAddress += street;
    if (number) fullAddress += `, ${number}`;
    if (complement) fullAddress += `, ${complement}`;
    if (neighborhood) fullAddress += ` - ${neighborhood}`;
    if (city) fullAddress += `, ${city}`;
    if (state) fullAddress += ` - ${state}`;
    if (cep) fullAddress += ` - CEP: ${cep}`;

    return fullAddress;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    if (!validateCNPJ(newClient.cnpj)) {
      notify.warning("CNPJ inválido!");
      return;
    }

    // Validar campos obrigatórios do endereço
    if (
      !addressForm.cep ||
      !addressForm.street ||
      !addressForm.number ||
      !addressForm.neighborhood ||
      !addressForm.city ||
      !addressForm.state
    ) {
      notify.warning("Por favor, preencha todos os campos obrigatórios do endereço!");
      return;
    }

    const fullAddress = buildFullAddress();
    const clientData = { ...newClient, address: fullAddress };

    api
      .post("/clients", clientData)
      .then(() => {
        notify.success("Cliente cadastrado com sucesso!");
        setShowModal(false);
        setNewClient({
          companyName: "",
          cnpj: "",
          stateInscr: "",
          email: "",
          address: "",
          phone: "",
          observation: "",
        });
        setAddressForm({
          cep: "",
          street: "",
          number: "",
          neighborhood: "",
          city: "",
          state: "",
          complement: "",
        });
        fetchClients();
      })
      .catch((err) => {
        console.error("Erro ao cadastrar cliente:", err);
        notify.apiError(err, "Erro ao cadastrar cliente.");
      });
  };

  // Clientes em ordem alfabética (ignora maiúsculas/acentos), filtrados pela
  // busca por nome, CNPJ, e-mail ou telefone.
  const clientTerm = clientSearch.trim().toLowerCase();
  const clientTermDigits = clientSearch.replace(/\D/g, "");
  const visibleClients = [...clients]
    .sort((a, b) => a.companyName.localeCompare(b.companyName, "pt-BR", { sensitivity: "base" }))
    .filter((c) => !onlyStale || isStale(c))
    .filter(
      (c) =>
        !clientTerm ||
        c.companyName.toLowerCase().includes(clientTerm) ||
        (c.email || "").toLowerCase().includes(clientTerm) ||
        (clientTermDigits !== "" &&
          ((c.cnpj || "").replace(/\D/g, "").includes(clientTermDigits) ||
            (c.phone || "").replace(/\D/g, "").includes(clientTermDigits)))
    );

  const staleCount = clients.filter(isStale).length;

  return (
    <div className="clients-container">
      <Sidebar />
      <div className="clients-content">

        {/* Header */}
        <div className="page-header">
          <div>
            <h1><FaUsers className="page-title-icon" /> Clientes</h1>
            <p>{clients.length} cliente(s) cadastrado(s)</p>
          </div>
          <div className="orders-toolbar-actions">
            <button className="btn btn-ghost btn-icon-sm" onClick={exportClients} disabled={clients.length === 0}>
              <FaFileExcel /> Excel/CSV
            </button>
            <button className="btn btn-success" onClick={() => setShowModal(true)}>
              <FaPlus /> Novo Cliente
            </button>
          </div>
        </div>

        {clients.length > 0 && (
          <div className="toolbar" style={{ marginBottom: "1.25rem", flexWrap: "wrap", display: "flex", gap: "12px", alignItems: "center" }}>
            <div className="order-search-bar" style={{ width: "420px", maxWidth: "100%" }}>
              <FaSearch className="order-search-icon" />
              <input
                type="text"
                value={clientSearch}
                onChange={(e) => setClientSearch(e.target.value)}
                placeholder="Buscar cliente por nome, CNPJ, e-mail ou telefone..."
                aria-label="Buscar cliente"
              />
            </div>
            <button
              type="button"
              className={`chip ${onlyStale ? "active" : ""}`}
              onClick={() => setOnlyStale((v) => !v)}
              title="Mostrar só clientes ativos que estão sem comprar"
            >
              <FaClock /> Sem comprar há mais de
              <input
                type="number"
                min={1}
                value={staleDays}
                onClick={(e) => e.stopPropagation()}
                onChange={(e) => changeStaleDays(e.target.value)}
                aria-label="Dias sem comprar"
                style={{ width: "58px", height: "26px", padding: "0 6px", margin: "0 4px" }}
              />
              dias ({staleCount})
            </button>
          </div>
        )}

        {/* Grid de clientes */}
        {clients.length === 0 ? (
          <div className="empty-state">
            <div className="empty-icon"><FaUsers /></div>
            <h3>Nenhum cliente cadastrado</h3>
            <p>Clique em "Novo Cliente" para começar</p>
          </div>
        ) : visibleClients.length === 0 ? (
          <p style={{ color: "var(--color-text-muted)" }}>Nenhum cliente encontrado na busca.</p>
        ) : (
          <div className="clients-grid">
            {visibleClients.map((client) => (
              <div key={client.id} className={`client-card ${!client.active ? "client-card-inactive" : ""}`}>
                <div className="client-card-name-row">
                  <span className="client-card-name">
                    <FaBuilding className="card-icon" /> {client.companyName}
                  </span>
                  <div className="client-card-actions">
                    <button
                      type="button"
                      className="btn btn-ghost btn-icon-square"
                      onClick={() => openHistory(client)}
                      title="Histórico de compras"
                      aria-label="Histórico de compras"
                    >
                      <FaHistory />
                    </button>
                    <ToggleSwitch
                      checked={client.active}
                      onChange={(next) => handleToggleActive(client, next)}
                      id={`client-toggle-${client.id}`}
                    />
                    <button
                      type="button"
                      className="btn btn-ghost btn-icon-square"
                      onClick={() => handleOpenEdit(client)}
                      title="Editar cliente"
                    >
                      <FaPencilAlt />
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-icon-square"
                      onClick={() => setClientToDelete(client)}
                      title="Excluir cliente"
                      style={{ color: "var(--color-danger)" }}
                    >
                      <FaTrash />
                    </button>
                  </div>
                </div>
                <div className="client-card-info">
                  <div className="client-info-row">
                    <strong>CNPJ</strong> {client.cnpj}
                  </div>
                  <div className="client-info-row">
                    <strong>IE</strong> {client.stateInscr || '—'}
                  </div>
                  <div className="client-info-row">
                    <FaEnvelope className="row-icon" /> {client.email}
                  </div>
                  <div className="client-info-row">
                    <FaPhone className="row-icon" /> {client.phone}
                  </div>
                  <div className="client-info-row" style={{ flexDirection: 'column', alignItems: 'flex-start' }}>
                    <span><FaMapMarkerAlt className="row-icon" /> {client.address}</span>
                  </div>
                  {(() => {
                    const st = stats[client.id];
                    const days = daysSinceLastOrder(client.id);
                    return (
                      <div className="client-stats">
                        {st ? (
                          <>
                            <span><strong>{st.ordersCount}</strong> pedido(s)</span>
                            <span>Total <strong>{fmtCurrency(st.totalSpent)}</strong></span>
                            <span>Ticket médio <strong>{fmtCurrency(st.averageTicket)}</strong></span>
                            <span>Última compra <strong>{fmtDate(st.lastOrderAt)}</strong></span>
                          </>
                        ) : (
                          <span>Ainda não comprou</span>
                        )}
                        {isStale(client) && (
                          <span className="badge badge-warning">
                            {days === null ? "Nunca comprou" : `Sem comprar há ${days} dias`}
                          </span>
                        )}
                      </div>
                    );
                  })()}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Modal Histórico de compras */}
        {historyClient && (
          <div className="modal-overlay" onClick={(e) => { if (e.target === e.currentTarget) setHistoryClient(null); }}>
            <div className="modal" style={{ maxWidth: "620px" }}>
              <div className="modal-header">
                <h2><FaHistory className="modal-title-icon" /> {historyClient.companyName}</h2>
                <button type="button" className="modal-close" aria-label="Fechar" onClick={() => setHistoryClient(null)}><FaTimes /></button>
              </div>
              <div className="modal-body">
                {stats[historyClient.id] && (
                  <div className="stats-grid">
                    <div className="stat-card"><div className="stat-label">Pedidos</div><div className="stat-value">{stats[historyClient.id].ordersCount}</div></div>
                    <div className="stat-card"><div className="stat-label">Total comprado</div><div className="stat-value">{fmtCurrency(stats[historyClient.id].totalSpent)}</div></div>
                    <div className="stat-card"><div className="stat-label">Ticket médio</div><div className="stat-value">{fmtCurrency(stats[historyClient.id].averageTicket)}</div></div>
                  </div>
                )}
                {loadingHistory ? (
                  <p>Carregando...</p>
                ) : history.length === 0 ? (
                  <p className="text-muted">Este cliente ainda não tem pedidos.</p>
                ) : (
                  <div className="history-list">
                    {history.map((h) => (
                      <div key={h.id} className="history-item">
                        <div>
                          <span className="order-number">{h.orderNumber}</span> · {fmtDate(h.createdAt)}
                          <div className="text-muted">{h.factoryName} · {h.paymentMethod}</div>
                        </div>
                        <strong>{fmtCurrency(h.total)}</strong>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-ghost" onClick={() => setHistoryClient(null)}>Fechar</button>
              </div>
            </div>
          </div>
        )}

        {/* Modal Novo Cliente */}
        {showModal && (
          <div className="modal-overlay" onClick={(e) => { if (e.target === e.currentTarget) setShowModal(false); }}>
            <div className="modal" style={{ maxWidth: '640px' }}>
              <div className="modal-header">
                <h2><FaUsers className="modal-title-icon" /> Novo Cliente</h2>
                <button type="button" className="modal-close" aria-label="Fechar" onClick={() => setShowModal(false)}><FaTimes /></button>
              </div>

              <form onSubmit={handleSubmit}>
                <div className="modal-body">

                  {/* Dados da Empresa */}
                  <div className="section-divider"><FaBuilding /> Dados da Empresa</div>
                  <div className="form-group">
                    <label htmlFor="c-name">Nome da Empresa *</label>
                    <input id="c-name" type="text" name="companyName" value={newClient.companyName}
                      onChange={handleChange} placeholder="Ex: Lojas Silva Ltda." required />
                  </div>
                  <div className="form-row">
                    <div className="form-group">
                      <label htmlFor="c-cnpj">CNPJ *</label>
                      <input id="c-cnpj" type="text" name="cnpj" value={newClient.cnpj}
                        onChange={handleCNPJChange} placeholder="00.000.000/0000-00" maxLength={18} required />
                      {isLoadingCNPJ && (
                        <small className="cep-loading"><FaSpinner className="spin-icon" /> Consultando CNPJ na Receita Federal...</small>
                      )}
                      {cnpjAutoFilled && !isLoadingCNPJ && (
                        <small className="cep-loading" style={{ color: "var(--color-success)" }}>
                          <FaCheckCircle /> Dados preenchidos automaticamente. Revise antes de salvar.
                        </small>
                      )}
                    </div>
                    <div className="form-group">
                      <label htmlFor="c-ie">Inscrição Estadual</label>
                      <input id="c-ie" type="text" name="stateInscr" value={newClient.stateInscr}
                        onChange={handleChange} placeholder="000.000.000.000" />
                    </div>
                  </div>

                  {/* Contato */}
                  <div className="section-divider"><FaPhone /> Contato</div>
                  <div className="form-row">
                    <div className="form-group">
                      <label htmlFor="c-email">E-mail *</label>
                      <input id="c-email" type="email" name="email" value={newClient.email}
                        onChange={handleChange} placeholder="contato@empresa.com" required />
                    </div>
                    <div className="form-group">
                      <label htmlFor="c-phone">Telefone *</label>
                      <input id="c-phone" type="tel" name="phone" value={newClient.phone}
                        onChange={handleChange} placeholder="(11) 99999-9999" required />
                    </div>
                  </div>
                  <div className="form-group">
                    <label htmlFor="c-obs">Observações do Cliente</label>
                    <textarea id="c-obs" name="observation" value={newClient.observation}
                      onChange={handleChange} rows={3}
                      placeholder="Ex: preferências de entrega, combinados fixos com este cliente..." />
                    <small className="field-hint">Aparece já preenchido ao criar um pedido para este cliente.</small>
                  </div>

                  {/* Endereço */}
                  <div className="section-divider"><FaMapMarkerAlt /> Endereço</div>
                  <div className="form-group">
                    <label htmlFor="c-cep">CEP *</label>
                    <input id="c-cep" type="text" name="cep" value={addressForm.cep}
                      onChange={handleCEPChange} placeholder="00000-000" maxLength={9} required />
                    {isLoadingCEP && <small className="cep-loading"><FaSpinner className="spin-icon" /> Buscando CEP...</small>}
                  </div>
                  <div className="form-row">
                    <div className="form-group" style={{ flex: 2 }}>
                      <label htmlFor="c-street">Rua / Logradouro *</label>
                      <input id="c-street" type="text" name="street" value={addressForm.street}
                        onChange={handleAddressChange} placeholder="Nome da rua" required />
                    </div>
                    <div className="form-group">
                      <label htmlFor="c-number">Número *</label>
                      <input id="c-number" type="text" name="number" value={addressForm.number}
                        onChange={handleAddressChange} placeholder="123" required />
                    </div>
                  </div>
                  <div className="form-row">
                    <div className="form-group">
                      <label htmlFor="c-neighborhood">Bairro *</label>
                      <input id="c-neighborhood" type="text" name="neighborhood" value={addressForm.neighborhood}
                        onChange={handleAddressChange} placeholder="Nome do bairro" required />
                    </div>
                    <div className="form-group">
                      <label htmlFor="c-complement">Complemento</label>
                      <input id="c-complement" type="text" name="complement" value={addressForm.complement}
                        onChange={handleAddressChange} placeholder="Apto, Sala..." />
                    </div>
                  </div>
                  <div className="form-row">
                    <div className="form-group" style={{ flex: 2 }}>
                      <label htmlFor="c-city">Cidade *</label>
                      <input id="c-city" type="text" name="city" value={addressForm.city}
                        onChange={handleAddressChange} placeholder="Nome da cidade" required />
                    </div>
                    <div className="form-group">
                      <label htmlFor="c-state">Estado *</label>
                      <input id="c-state" type="text" name="state" value={addressForm.state}
                        onChange={handleAddressChange} placeholder="SP" maxLength={2} required />
                    </div>
                  </div>

                </div>

                <div className="modal-footer">
                  <button type="button" className="btn btn-ghost" onClick={() => setShowModal(false)}>Cancelar</button>
                  <button type="submit" className="btn btn-success"><FaCheck /> Salvar Cliente</button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Modal Editar Cliente */}
        {editingClient && (
          <div className="modal-overlay" onClick={(e) => { if (e.target === e.currentTarget) setEditingClient(null); }}>
            <div className="modal" style={{ maxWidth: '640px' }}>
              <div className="modal-header">
                <h2><FaPencilAlt className="modal-title-icon" /> Editar Cliente</h2>
                <button type="button" className="modal-close" aria-label="Fechar" onClick={() => setEditingClient(null)}><FaTimes /></button>
              </div>

              <form onSubmit={handleEditSubmit}>
                <div className="modal-body">
                  <div className="section-divider"><FaBuilding /> Dados da Empresa</div>
                  <div className="form-group">
                    <label htmlFor="e-name">Nome da Empresa *</label>
                    <input id="e-name" type="text" name="companyName" value={editForm.companyName}
                      onChange={handleEditChange} placeholder="Ex: Lojas Silva Ltda." required />
                  </div>
                  <div className="form-row">
                    <div className="form-group">
                      <label htmlFor="e-cnpj">CNPJ *</label>
                      <input id="e-cnpj" type="text" name="cnpj" value={editForm.cnpj}
                        onChange={handleEditChange} placeholder="00.000.000/0000-00" maxLength={18} required />
                    </div>
                    <div className="form-group">
                      <label htmlFor="e-ie">Inscrição Estadual</label>
                      <input id="e-ie" type="text" name="stateInscr" value={editForm.stateInscr}
                        onChange={handleEditChange} placeholder="000.000.000.000" />
                    </div>
                  </div>

                  <div className="section-divider"><FaPhone /> Contato</div>
                  <div className="form-row">
                    <div className="form-group">
                      <label htmlFor="e-email">E-mail *</label>
                      <input id="e-email" type="email" name="email" value={editForm.email}
                        onChange={handleEditChange} placeholder="contato@empresa.com" required />
                    </div>
                    <div className="form-group">
                      <label htmlFor="e-phone">Telefone *</label>
                      <input id="e-phone" type="tel" name="phone" value={editForm.phone}
                        onChange={handleEditChange} placeholder="(11) 99999-9999" required />
                    </div>
                  </div>
                  <div className="form-group">
                    <label htmlFor="e-obs">Observações do Cliente</label>
                    <textarea id="e-obs" name="observation" value={editForm.observation}
                      onChange={handleEditChange} rows={3}
                      placeholder="Ex: preferências de entrega, combinados fixos com este cliente..." />
                    <small className="field-hint">Aparece já preenchido ao criar um pedido para este cliente.</small>
                  </div>

                  <div className="section-divider"><FaMapMarkerAlt /> Endereço</div>
                  <div className="form-group">
                    <label htmlFor="e-address">Endereço Completo *</label>
                    <textarea id="e-address" name="address" value={editForm.address}
                      onChange={handleEditChange} placeholder="Rua, número, bairro, cidade - UF, CEP" rows={2} required />
                  </div>
                </div>

                <div className="modal-footer">
                  <button type="button" className="btn btn-ghost" onClick={() => setEditingClient(null)} disabled={savingEdit}>
                    Cancelar
                  </button>
                  <button type="submit" className="btn btn-success" disabled={savingEdit}>
                    <FaCheck /> {savingEdit ? "Salvando..." : "Salvar Alterações"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {clientToDelete && (
          <ConfirmModal
            title="Excluir Cliente"
            message={
              <>
                Tem certeza que deseja excluir <strong>{clientToDelete.companyName}</strong>?
                Esta ação não pode ser desfeita. Se este cliente já tiver pedidos registrados, a exclusão
                não será permitida — nesse caso, inative o cliente em vez de excluí-lo.
              </>
            }
            confirmLabel="Excluir"
            confirming={deleting}
            onConfirm={handleDeleteClient}
            onCancel={() => setClientToDelete(null)}
          />
        )}

      </div>
    </div>
  );
};

export default ClientsPage;
