// Indicador de estado de WhatsApp en el header
// Muestra: "Conectar WhatsApp" (con QR), "WhatsApp conectado", "WhatsApp dormido"
// Permite escanear QR, pausar y reanudar la conexión

import { useState, useEffect, useCallback } from "react";
import { connectSocket } from "../../services/socket";
import { getWhatsAppQR } from "../../services/api";

export default function WhatsAppStatus() {
  const [status, setStatus] = useState({ isReady: false, hasQr: false, isPaused: false, isInitializing: false, error: null });
  const [qrDataUrl, setQrDataUrl] = useState(null);
  const [showQr, setShowQr] = useState(false);

  // Escucha eventos de estado y QR desde Socket.io
  useEffect(() => {
    const socket = connectSocket();
    if (!socket) return;

    const handleStatus = (s) => {
      setStatus(s);
      if (s.isReady) setQrDataUrl(null);
    };

    const handleQr = (dataUrl) => {
      setStatus({ isReady: false, hasQr: true, isPaused: false, isInitializing: false, error: null });
      setQrDataUrl(dataUrl);
    };

    socket.on("whatsapp:status", handleStatus);
    socket.on("whatsapp:qr", handleQr);

    return () => {
      socket.off("whatsapp:status", handleStatus);
      socket.off("whatsapp:qr", handleQr);
    };
  }, []);

  // Timeout: cerrar modal si no llega QR en 60 segundos
  useEffect(() => {
    if (!showQr || qrDataUrl) return;
    const timer = setTimeout(() => setShowQr(false), 60000);
    return () => clearTimeout(timer);
  }, [showQr, qrDataUrl]);

  // Al abrir el modal, intentar obtener el QR ya generado vía REST
  useEffect(() => {
    if (!showQr) return;
    let cancelled = false;
    getWhatsAppQR()
      .then(res => {
        if (cancelled) return;
        if (res.qr) {
          setQrDataUrl(res.qr);
          setStatus({ isReady: false, hasQr: true, isPaused: false, isInitializing: false, error: null });
        }
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [showQr]);

  /** Abre/cierra el modal del código QR */
  const handleToggleQr = useCallback(() => {
    setShowQr(prev => !prev);
  }, []);

  /** Pausa el cliente WhatsApp (lo desconecta pero mantiene el servidor activo) */
  const handlePause = useCallback(async () => {
    try {
      await fetch("/api/whatsapp/pause", { method: "POST" });
    } catch {
      console.warn("Error al pausar WhatsApp");
    }
  }, []);

  /** Reanuda el cliente WhatsApp */
  const handleResume = useCallback(async () => {
    try {
      await fetch("/api/whatsapp/resume", { method: "POST" });
    } catch {
      console.warn("Error al reanudar WhatsApp");
    }
  }, []);

  /** Regenera el QR (reinicia el cliente WhatsApp) */
  const handleRestart = useCallback(async () => {
    setQrDataUrl(null);
    setStatus(prev => ({ ...prev, error: null }));
    try {
      await fetch("/api/whatsapp/restart", { method: "POST" });
    } catch {
      console.warn("Error al reiniciar WhatsApp");
    }
  }, []);

  // Estado: WhatsApp pausado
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

  // Estado: WhatsApp conectado y listo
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

  // Estado: desconectado, mostrando botón para conectar y modal QR
  return (
    <div className="whatsapp-status-container">
      <button
        className={`whatsapp-status waiting ${showQr ? "active" : ""}`}
        onClick={handleToggleQr}
        disabled={showQr}
      >
        <span className="whatsapp-dot" />
        {status.isInitializing ? "Inicializando..." : "Conectar WhatsApp"}
        {status.hasQr && !showQr && <span className="qr-pulse" />}
      </button>

      {/* Modal del código QR */}
      {showQr && (
        <div className="whatsapp-qr-modal" onClick={() => setShowQr(false)}>
          <div className="whatsapp-qr-card" onClick={e => e.stopPropagation()}>
            <h3>Conectar WhatsApp</h3>
            <p className="qr-help">
              Abre WhatsApp en tu teléfono → Menú → WhatsApp Web →
              Escanea este código QR
            </p>
            {status.error ? (
              <div className="whatsapp-qr-error">
                <p>Error al iniciar navegador: {status.error}</p>
              </div>
            ) : qrDataUrl ? (
              <img src={qrDataUrl} alt="QR WhatsApp" className="whatsapp-qr-img" />
            ) : (
              <div className="whatsapp-qr-loading">
                <div className="spinner" />
                <p>{status.isInitializing ? "Iniciando navegador..." : "Esperando código QR..."}</p>
              </div>
            )}
            <p className="qr-number">+57 302 7132510</p>
            <div className="qr-actions">
              <button className="btn btn-sm btn-outline" onClick={handleRestart}>
                Regenerar QR
              </button>
              <button className="btn btn-sm btn-outline" onClick={() => setShowQr(false)}>
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
