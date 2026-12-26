"use client";

import { useEffect, useRef, useState } from "react";
import { CircleNotch, QrCode, Copy, Check } from "@phosphor-icons/react";
import { doc, onSnapshot } from "firebase/firestore";
import { db } from "@/lib/firebase/config";
import type { Reservation } from "@/types/reservation";

type Step = "idle" | "loading" | "qr" | "confirmed";

// Gera o PIX (API de Orders do MercadoPago) de uma reserva e mostra o QR Code +
// copia-e-cola DENTRO do app. A API de Orders não exige CPF — é só clicar e o
// QR aparece. Ao pagar, a confirmação acontece de dois jeitos (redundantes):
//   1) polling: o app consulta /api/mercadopago/pix/status, que confirma a
//      reserva no servidor assim que a order é aprovada;
//   2) onSnapshot na reserva: pega a confirmação feita pelo webhook também.
export function MercadoPagoPixButton({
  reservation,
  label = "Pagar via PIX",
  onConfirmed,
}: {
  reservation: Reservation;
  label?: string;
  onConfirmed?: () => void;
}) {
  const [step, setStep] = useState<Step>("idle");
  const [orderId, setOrderId] = useState("");
  const [qrCode, setQrCode] = useState("");
  const [qrCodeBase64, setQrCodeBase64] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const loadingRef = useRef(false);

  function markConfirmed() {
    setStep("confirmed");
    onConfirmed?.();
  }

  // Backup: ouve a reserva. Se o webhook confirmar (status → confirmed),
  // mostra o sucesso mesmo sem o polling pegar.
  useEffect(() => {
    if (step !== "qr") return;
    const ref = doc(db, "businesses", reservation.businessId, "reservations", reservation.id);
    const unsub = onSnapshot(ref, (snap) => {
      if (snap.data()?.status === "confirmed") markConfirmed();
    });
    return () => unsub();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, reservation.businessId, reservation.id]);

  // Polling: enquanto o QR está na tela, consulta o status a cada 4s.
  useEffect(() => {
    if (step !== "qr" || !orderId) return;
    let active = true;
    const timer = setInterval(async () => {
      try {
        const res = await fetch("/api/mercadopago/pix/status", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ orderId }),
        });
        const data = await res.json();
        if (active && data.paid) markConfirmed();
      } catch {
        /* rede instável — tenta de novo no próximo tick */
      }
    }, 4000);
    return () => {
      active = false;
      clearInterval(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, orderId]);

  async function generate() {
    if (loadingRef.current) return;
    loadingRef.current = true;
    setStep("loading");
    setError(null);
    try {
      const res = await fetch("/api/mercadopago/pix", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          businessId: reservation.businessId,
          reservationId: reservation.id,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.qrCode) {
        setError(data.error || "Não foi possível gerar o PIX. Tente novamente.");
        setStep("idle");
        return;
      }
      setOrderId(data.orderId);
      setQrCode(data.qrCode);
      setQrCodeBase64(data.qrCodeBase64 || "");
      setStep("qr");
    } catch (e) {
      console.error("[mercadopago-pix-button]", e);
      setError("Não foi possível gerar o PIX. Tente novamente.");
      setStep("idle");
    } finally {
      loadingRef.current = false;
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(qrCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* ignore */
    }
  }

  // ── Confirmado ──────────────────────────────────────────────────────────
  if (step === "confirmed") {
    return (
      <div style={{ display: "flex", alignItems: "center", gap: "8px", color: "var(--ocean)", fontSize: "13px", fontWeight: 700 }}>
        <Check size={16} weight="bold" /> Pagamento confirmado! Sua aula está garantida.
      </div>
    );
  }

  // ── QR Code / copia-e-cola ──────────────────────────────────────────────
  if (step === "qr") {
    return (
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "10px" }}>
        {qrCodeBase64 ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            // Detecta PNG vs JPEG pela assinatura do base64 ("/9j/" = JPEG).
            src={`data:image/${qrCodeBase64.startsWith("/9j/") ? "jpeg" : "png"};base64,${qrCodeBase64}`}
            alt="QR Code PIX"
            width={180}
            height={180}
            style={{ borderRadius: "10px", background: "#fff", padding: "8px" }}
          />
        ) : null}
        <p style={{ fontSize: "11.5px", color: "var(--text-2)", textAlign: "center", lineHeight: 1.5 }}>
          Escaneie o QR Code ou copie o código no app do seu banco.
          <br />A confirmação é automática.
        </p>
        <button onClick={copy} className="btn-outline" style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "12.5px", padding: "8px 14px" }}>
          {copied ? <Check size={14} /> : <Copy size={14} />}
          {copied ? "Código copiado!" : "Copiar código PIX"}
        </button>
        <div style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "11.5px", color: "var(--text-3)" }}>
          <CircleNotch size={13} className="ph-spin" /> Aguardando pagamento...
        </div>
      </div>
    );
  }

  // ── Botão inicial (gera o PIX direto, sem CPF) ──────────────────────────
  const loading = step === "loading";
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
      <button
        onClick={generate}
        disabled={loading}
        className="btn-primary"
        style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: "8px", fontWeight: 700, fontSize: "12.5px", padding: "0 14px", height: "36px" }}
      >
        {loading ? <CircleNotch size={15} className="ph-spin" /> : <QrCode size={16} weight="bold" />}
        {loading ? "Gerando PIX..." : label}
      </button>
      {error && (
        <span style={{ fontSize: "12px", color: "var(--sunset-2)" }}>{error}</span>
      )}
    </div>
  );
}
