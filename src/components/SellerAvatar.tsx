import React, { useEffect, useState } from "react";

interface SellerAvatarProps {
  name: string;
  logo?: string | null;
}

// Até duas iniciais do nome ("Maria da Silva" -> "MS").
function getInitials(name: string) {
  const parts = name.trim().split(/\s+/).filter((p) => p.length > 2 || /^[A-Za-zÀ-ÿ]/.test(p));
  if (parts.length === 0) return "?";
  const first = parts[0][0];
  const last = parts.length > 1 ? parts[parts.length - 1][0] : "";
  return (first + last).toUpperCase();
}

/**
 * Foto do vendedor. Sem foto (ou se a imagem não carregar), mostra um círculo
 * com as iniciais do nome em vez de uma bola vazia.
 */
const SellerAvatar: React.FC<SellerAvatarProps> = ({ name, logo }) => {
  const [failed, setFailed] = useState(false);

  useEffect(() => setFailed(false), [logo]);

  if (logo && logo.trim() && !failed) {
    return <img src={logo} alt={`Foto de ${name}`} className="seller-logo" onError={() => setFailed(true)} />;
  }

  return (
    <div className="seller-logo seller-avatar-initials" role="img" aria-label={`Iniciais de ${name}`}>
      {getInitials(name)}
    </div>
  );
};

export default SellerAvatar;
