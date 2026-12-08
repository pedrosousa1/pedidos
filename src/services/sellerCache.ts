import { useCallback, useEffect, useState } from "react";
import api from "./api";

export interface SellerProfile {
  id: number;
  name: string;
  email?: string;
  phones?: string[];
  representation?: string | null;
  logo?: string | null;
  monthlyGoal?: number | null;
}

const STORAGE_KEY = "sellerProfile";

// Cópia em memória: evita ler/parsear o localStorage a cada troca de página e
// serve de fallback quando o navegador bloqueia o armazenamento.
let memory: SellerProfile | null = null;
// Requisição em andamento compartilhada: várias telas montando ao mesmo tempo
// (menu lateral + página) fazem uma única chamada a /auth/me.
let inflight: Promise<SellerProfile> | null = null;
const listeners = new Set<(seller: SellerProfile | null) => void>();

const notifyListeners = () => listeners.forEach((fn) => fn(memory));

/** Perfil guardado, ou null se não houver ou se for de outra conta. */
export function getCachedSeller(): SellerProfile | null {
  if (memory) return memory;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed: SellerProfile = JSON.parse(raw);
    // Só vale se pertence ao usuário logado (evita mostrar dados de outra conta).
    if (String(parsed.id) !== localStorage.getItem("sellerId")) return null;
    memory = parsed;
    return parsed;
  } catch {
    return null;
  }
}

export function setCachedSeller(seller: SellerProfile) {
  memory = seller;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(seller));
  } catch {
    // Armazenamento cheio/bloqueado (ex: logo muito grande): segue só em memória.
  }
  notifyListeners();
}

/** Limpa o perfil guardado — chamar no login, cadastro, logout e sessão expirada. */
export function clearCachedSeller() {
  memory = null;
  inflight = null;
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignora
  }
  notifyListeners();
}

function fetchSeller(): Promise<SellerProfile> {
  if (!inflight) {
    inflight = api
      .get("/auth/me")
      .then((res) => {
        setCachedSeller(res.data);
        return res.data as SellerProfile;
      })
      .finally(() => {
        inflight = null;
      });
  }
  return inflight;
}

/**
 * Dados do vendedor logado. Mostra na hora o que está guardado (sem piscar nem
 * "Carregando...") e atualiza em segundo plano; quem editar o perfil chama
 * setCachedSeller e todas as telas abertas atualizam juntas.
 */
export function useSeller() {
  const [seller, setSeller] = useState<SellerProfile | null>(() => getCachedSeller());

  useEffect(() => {
    listeners.add(setSeller);
    fetchSeller().catch((err) => console.error("Erro ao buscar vendedor:", err));
    return () => {
      listeners.delete(setSeller);
    };
  }, []);

  const refresh = useCallback(() => fetchSeller(), []);

  return { seller, refresh };
}
