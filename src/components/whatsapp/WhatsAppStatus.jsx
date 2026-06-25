import { useState, useEffect, useCallback } from "react";
import { connectSocket } from "../../services/socket";
import { getWhatsAppQR } from "../../services/api";

export default function WhatsAppStatus() {
  const [status, setStatus] = useState({ isReady: false, hasQr: false, isPaused: false });
  const [qrDataUrl, setQrDataUrl] = useState(null);
  const [showQr, setShowQr] = useState(false);
  const [loadingQr, setLoadingQr] = useState(false);

  useEffect(() => {
    const socket = connectSocket();
    if (!socket) return;

    const handleStatus = (s) => {
      setStatus(s);
      if (s.isReady) setQrDataUrl(null);
    };

    const handleQr = (dataUrl) => {
      setStatus({ isReady: false, hasQr: true, isPaused: false });
      setQrDataUrl(dataUrl);
    };

    socket.on("whatsapp:status", handleStatus);
    socket.on("whatsapp:qr", handleQr);

    return () => {
      socket.off("whatsapp:status", handleStatus);
      socket.off("whatsapp:qr", handleQr);
    };
  }, []);

  const handleToggleQr = useCallback(async () => {
    if (showQr) {
      setShowQr(false);
      return;
    }
    setLoadingQr(true);
    try {
      const data = await getWhatsAppQR();
      if (data.qr) {
        setQrDataUrl(data.qr);
        setShowQr(true);
      } else {
        setShowQr(true);
      }
    } catch {
      console.warn("Error al obtener QR");
    }
    setLoadingQr(false);
  }, [showQr]);

  const handlePause = useCallback(async () => {
    try {
      await fetch("/api/whatsapp/pause", { method: "POST" });
    } catch {
      console.warn("Error al pausar WhatsApp");
    }
  }, []);

  const handleResume = useCallback(async () => {
    try {
      await fetch("/api/whatsapp/resume", { method: "POST" });
    } catch {
      console.warn("Error al reanudar WhatsApp");
    }
  }, []);

  if (status.isPaused) {
    return (
      <div className="whatsapp-status-container">
        <div className="whatsapp-status asleep">
          <span className="whatsapp-dot" />
          WhatsApp dormido
        </div>
        <button className="btn btn-sm btn-outline" onClick={handleResume}>
          Reanudar
        </button>
      </div>
    );
  }

  if (status.isReady) {
    return (
      <div className="whatsapp-status-container">
        <div className="whatsapp-status ready">
          <span className="whatsapp-dot" />
          WhatsApp conectado
        </div>
        <button className="btn btn-sm btn-danger-outline" onClick={handlePause}>
          Dormir
        </button>
      </div>
    );
  }

  return (
    <div className="whatsapp-status-container">
      <button
        className={`whatsapp-status waiting ${showQr ? "active" : ""}`}
        onClick={handleToggleQr}
        disabled={loadingQr}
      >
        <span className="whatsapp-dot" />
        {loadingQr ? "Cargando..." : "Conectar WhatsApp"}
        {status.hasQr && !showQr && <span className="qr-pulse" />}
      </button>

      {showQr && (
        <div className="whatsapp-qr-modal" onClick={() => setShowQr(false)}>
          <div className="whatsapp-qr-card" onClick={e => e.stopPropagation()}>
            <h3>Conectar WhatsApp</h3>
            <p className="qr-help">
              Abre WhatsApp en tu teléfono → Menú → WhatsApp Web →
              Escanea este código QR
            </p>
            {qrDataUrl ? (
              <img src={qrDataUrl} alt="QR WhatsApp" className="whatsapp-qr-img" />
            ) : (
              <div className="whatsapp-qr-loading">
                <div className="spinner" />
                <p>Esperando código QR...</p>
              </div>
            )}
            <p className="qr-number">+57 302 7132510</p>
            <button className="btn btn-sm btn-outline" onClick={() => setShowQr(false)}>
              Cerrar
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
