"use client";

import { useEffect, useState, useMemo } from "react";
import {
  Coins, MagnifyingGlass, CircleNotch, Ticket, Plus, X, Check,
  CaretUp, CaretDown, Minus, WhatsappLogo,
} from "@phosphor-icons/react";
import { useBusinessId } from "@/hooks/useBusinessId";
import { listCustomers, grantCredits } from "@/lib/firebase/customers";
import type { Customer } from "@/types/customer";

type SortKey = "name" | "credits";
type SortDir = "asc" | "desc";

const APP_URL = process.env.NEXT_PUBLIC_APP_URL ?? "https://ivansurf.partiu.life";

// Converte o telefone cadastrado num número no formato do WhatsApp (só dígitos,
// com DDI 55 do Brasil). Retorna null se não houver telefone utilizável.
function whatsappNumber(phone?: string): string | null {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 10) return null;
  return digits.startsWith("55") && digits.length >= 12 ? digits : `55${digits}`;
}

function firstName(name?: string): string {
  return (name || "").trim().split(/\s+/)[0] || "surfista";
}

// Mensagem leve e chamativa convidando o aluno pra uma aula, citando o saldo.
function whatsappMessage(name: string | undefined, credits: number): string {
  const nome = firstName(name);
  const link = `${APP_URL}/aluno/agenda`;
  if (credits > 0) {
    const s = credits !== 1 ? "s" : "";
    return (
      `Fala, ${nome}! 🤙🌊\n\n` +
      `Aqui é da Ivan Silva Surf School! Passando pra avisar que você tem ${credits} parafina${s} ` +
      `no seu saldo — ou seja, ${credits} aula${s} esperando por você! 🏄\n\n` +
      `Bora garantir sua próxima sessão? É rapidinho, é só escolher o horário por aqui:\n${link}\n\n` +
      `O mar tá chamando! 🌊`
    );
  }
  return (
    `Fala, ${nome}! 🤙🌊\n\n` +
    `Aqui é da Ivan Silva Surf School! Que tal voltar pra água? 🏄\n\n` +
    `Você já pode reservar sua próxima aula pelo site e pagar na hora via Pix, ` +
    `ou garantir um pacote de parafinas com desconto:\n${link}\n\n` +
    `O mar tá te esperando! Bora marcar? 🌊`
  );
}

function whatsappLink(c: Customer): string | null {
  const num = whatsappNumber(c.phone);
  if (!num) return null;
  return `https://wa.me/${num}?text=${encodeURIComponent(whatsappMessage(c.name, c.creditBalance ?? 0))}`;
}

export default function CreditosPage() {
  const businessId = useBusinessId();
  const [loading, setLoading] = useState(true);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [search, setSearch] = useState("");
  const [onlyWithCredits, setOnlyWithCredits] = useState(false);
  const [sortKey, setSortKey] = useState<SortKey>("credits");
  const [sortDir, setSortDir] = useState<SortDir>("desc");
  const [granting, setGranting] = useState<Customer | null>(null);
  const [toast, setToast] = useState<string>("");

  useEffect(() => {
    if (!businessId) return;
    (async () => {
      setLoading(true);
      try {
        const list = await listCustomers(businessId);
        setCustomers(list);
      } catch (e) {
        console.error("[creditos]", e);
      } finally {
        setLoading(false);
      }
    })();
  }, [businessId]);

  function toggleSort(key: SortKey) {
    if (sortKey === key) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir(key === "name" ? "asc" : "desc");
    }
  }

  // Atualiza o saldo de um aluno na lista local após conceder crédito.
  function applyNewBalance(customerId: string, newBalance: number) {
    setCustomers((prev) =>
      prev.map((c) => (c.id === customerId ? { ...c, creditBalance: newBalance } : c)),
    );
  }

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    let list = customers.filter((c) => {
      const credits = c.creditBalance ?? 0;
      if (onlyWithCredits && credits <= 0) return false;
      if (!q) return true;
      return (
        (c.email ?? "").toLowerCase().includes(q) ||
        (c.name ?? "").toLowerCase().includes(q)
      );
    });

    list = [...list].sort((a, b) => {
      let cmp: number;
      if (sortKey === "name") {
        cmp = (a.name ?? "").localeCompare(b.name ?? "", "pt-BR", { sensitivity: "base" });
      } else {
        cmp = (a.creditBalance ?? 0) - (b.creditBalance ?? 0);
      }
      return sortDir === "asc" ? cmp : -cmp;
    });
    return list;
  }, [customers, search, onlyWithCredits, sortKey, sortDir]);

  const totalCredits = customers.reduce((sum, c) => sum + (c.creditBalance ?? 0), 0);
  const comParafinas = customers.filter((c) => (c.creditBalance ?? 0) > 0).length;

  const sortIcon = (col: SortKey) =>
    sortKey !== col ? null : sortDir === "asc"
      ? <CaretUp size={11} weight="bold" style={{ marginLeft: 3 }} />
      : <CaretDown size={11} weight="bold" style={{ marginLeft: 3 }} />;

  return (
    <div className="admin-page" style={{ maxWidth: "960px", margin: "0 auto" }}>
      <header className="rise" style={{ marginBottom: "24px" }}>
        <span className="section-label" style={{ marginBottom: "12px" }}>
          <Coins size={11} /> Créditos
        </span>
        <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", flexWrap: "wrap", gap: "12px", marginTop: "12px" }}>
          <div>
            <h1 className="font-display admin-title" style={{ color: "var(--text-1)", lineHeight: 1.05 }}>
              Gerenciar créditos
            </h1>
            {!loading && (
              <p style={{ marginTop: "6px", fontSize: "13.5px", color: "var(--text-2)" }}>
                {comParafinas} com parafinas · {totalCredits} parafina{totalCredits !== 1 ? "s" : ""} no total
              </p>
            )}
          </div>

          <div className="credit-search-wrap" style={{ position: "relative" }}>
            <MagnifyingGlass size={15} style={{ position: "absolute", left: "12px", top: "50%", transform: "translateY(-50%)", color: "var(--text-3)", pointerEvents: "none" }} />
            <input
              type="text"
              placeholder="Buscar por e-mail ou nome..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="warm-input"
              style={{ paddingLeft: "36px", width: "280px", height: "38px", fontSize: "13px" }}
            />
          </div>
        </div>

        {/* Filtro: apenas com parafinas */}
        <label style={{ display: "inline-flex", alignItems: "center", gap: "8px", marginTop: "14px", cursor: "pointer", fontSize: "13px", color: "var(--text-2)", userSelect: "none" }}>
          <input
            type="checkbox"
            checked={onlyWithCredits}
            onChange={(e) => setOnlyWithCredits(e.target.checked)}
            style={{ width: "15px", height: "15px", accentColor: "var(--ocean)", cursor: "pointer" }}
          />
          Mostrar apenas alunos com parafinas
        </label>
      </header>

      {loading ? (
        <div style={{ display: "flex", justifyContent: "center", padding: "64px" }}>
          <CircleNotch size={26} className="ph-spin" style={{ color: "var(--ocean)" }} />
        </div>
      ) : rows.length === 0 ? (
        <div className="card" style={{ padding: "48px", textAlign: "center" }}>
          <Coins size={32} style={{ color: "var(--text-3)", margin: "0 auto 12px" }} />
          <p style={{ fontSize: "14px", color: "var(--text-2)" }}>
            {search || onlyWithCredits ? "Nenhum aluno encontrado." : "Nenhum aluno cadastrado ainda."}
          </p>
        </div>
      ) : (
        <>
        {/* Ordenação (mobile) */}
        <div className="sort-bar">
          <span className="sort-bar-label">Ordenar:</span>
          <button className={`sort-chip ${sortKey === "credits" ? "active" : ""}`} onClick={() => toggleSort("credits")}>
            Parafinas {sortKey === "credits" ? sortIcon("credits") : null}
          </button>
          <button className={`sort-chip ${sortKey === "name" ? "active" : ""}`} onClick={() => toggleSort("name")}>
            Nome {sortKey === "name" ? sortIcon("name") : null}
          </button>
        </div>

        {/* Tabela (desktop) */}
        <div className="credit-table-wrap card rise-2" style={{ overflow: "hidden" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "13px" }}>
            <thead>
              <tr style={{ borderBottom: "1px solid var(--border)", background: "var(--bg-3)" }}>
                <th
                  onClick={() => toggleSort("name")}
                  className="th-sort"
                  style={{ padding: "12px 16px", textAlign: "left" }}
                >
                  <span style={{ display: "inline-flex", alignItems: "center" }}>Aluno {sortIcon("name")}</span>
                </th>
                <th
                  onClick={() => toggleSort("credits")}
                  className="th-sort"
                  style={{ padding: "12px 16px", textAlign: "center" }}
                >
                  <span style={{ display: "inline-flex", alignItems: "center" }}>Parafinas {sortIcon("credits")}</span>
                </th>
                <th style={{ padding: "12px 16px", textAlign: "right", fontSize: "11px", fontWeight: 700, color: "var(--text-3)", textTransform: "uppercase", letterSpacing: "0.07em" }}>Ações</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((c, i) => {
                const credits = c.creditBalance ?? 0;
                const wa = whatsappLink(c);
                return (
                  <tr key={c.id} style={{ borderBottom: i < rows.length - 1 ? "1px solid var(--border)" : "none", transition: "background 0.12s" }}
                    onMouseEnter={e => { (e.currentTarget as HTMLElement).style.background = "var(--bg-3)"; }}
                    onMouseLeave={e => { (e.currentTarget as HTMLElement).style.background = ""; }}
                  >
                    {/* Aluno */}
                    <td style={{ padding: "14px 16px" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                        <div style={{ width: "36px", height: "36px", borderRadius: "50%", background: "var(--bg-4)", border: "1px solid var(--border)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "14px", fontWeight: 700, color: "var(--ocean)", flexShrink: 0 }}>
                          {(c.name || "?").charAt(0).toUpperCase()}
                        </div>
                        <div>
                          <p style={{ fontSize: "13.5px", fontWeight: 700, color: "var(--text-1)" }}>{c.name || "Aluno"}</p>
                          <p style={{ fontSize: "11.5px", color: "var(--text-2)", marginTop: "1px" }}>{c.email || "—"}</p>
                        </div>
                      </div>
                    </td>

                    {/* Parafinas */}
                    <td style={{ padding: "14px 16px", textAlign: "center" }}>
                      <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: "5px" }}>
                        <Ticket size={14} style={{ color: credits > 0 ? "var(--teal-light)" : "var(--text-3)" }} />
                        <span className="font-display" style={{ fontSize: "1.2rem", color: credits > 0 ? "var(--teal-light)" : "var(--text-3)" }}>
                          {credits}
                        </span>
                      </div>
                    </td>

                    {/* Ações */}
                    <td style={{ padding: "14px 16px" }}>
                      <div style={{ display: "flex", alignItems: "center", justifyContent: "flex-end", gap: "8px" }}>
                        {wa ? (
                          <a href={wa} target="_blank" rel="noopener noreferrer" className="btn-wa" title={`Chamar ${firstName(c.name)} no WhatsApp`}>
                            <WhatsappLogo size={14} weight="fill" /> <span>WhatsApp</span>
                          </a>
                        ) : (
                          <span className="btn-wa-off" title="Este aluno não cadastrou WhatsApp">
                            <WhatsappLogo size={14} /> <span>Sem WhatsApp</span>
                          </span>
                        )}
                        <button onClick={() => setGranting(c)} className="btn-grant">
                          <Plus size={13} weight="bold" /> <span>Parafinas</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Cards (mobile) */}
        <div className="credit-cards">
          {rows.map((c) => {
            const credits = c.creditBalance ?? 0;
            const wa = whatsappLink(c);
            return (
              <div key={c.id} className="credit-card card">
                <div className="cc-head">
                  <div className="cc-avatar">{(c.name || "?").charAt(0).toUpperCase()}</div>
                  <div className="cc-id">
                    <p className="cc-name">{c.name || "Aluno"}</p>
                    <p className="cc-email">{c.email || "—"}</p>
                  </div>
                  <div className="cc-credits">
                    <Ticket size={15} style={{ color: credits > 0 ? "var(--teal-light)" : "var(--text-3)" }} />
                    <span className="font-display" style={{ fontSize: "1.25rem", color: credits > 0 ? "var(--teal-light)" : "var(--text-3)" }}>{credits}</span>
                  </div>
                </div>
                <div className="cc-actions">
                  {wa ? (
                    <a href={wa} target="_blank" rel="noopener noreferrer" className="btn-wa cc-btn" title={`Chamar ${firstName(c.name)} no WhatsApp`}>
                      <WhatsappLogo size={15} weight="fill" /> <span>WhatsApp</span>
                    </a>
                  ) : (
                    <span className="btn-wa-off cc-btn">
                      <WhatsappLogo size={15} /> <span>Sem WhatsApp</span>
                    </span>
                  )}
                  <button onClick={() => setGranting(c)} className="btn-grant cc-btn">
                    <Plus size={14} weight="bold" /> <span>Parafinas</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
        </>
      )}

      {granting && (
        <GrantModal
          customer={granting}
          businessId={businessId!}
          onClose={() => setGranting(null)}
          onGranted={(newBalance, delta) => {
            applyNewBalance(granting.id, newBalance);
            setToast(`${delta > 0 ? "+" : ""}${delta} parafina${Math.abs(delta) !== 1 ? "s" : ""} para ${granting.name || "aluno"}. Novo saldo: ${newBalance}.`);
            setGranting(null);
            setTimeout(() => setToast(""), 5000);
          }}
        />
      )}

      {toast && (
        <div className="credit-toast">
          <Check size={16} weight="bold" style={{ color: "var(--teal-light)", flexShrink: 0 }} />
          {toast}
        </div>
      )}

      <style>{`
        .admin-page { padding: 32px 28px 60px; }
        .admin-title { font-size: 2rem; }
        .ph-spin { animation: ph-spin 0.9s linear infinite; }
        @keyframes ph-spin { to { transform: rotate(360deg); } }
        .th-sort {
          font-size: 11px; font-weight: 700; color: var(--text-3);
          text-transform: uppercase; letter-spacing: 0.07em;
          cursor: pointer; user-select: none;
        }
        .th-sort:hover { color: var(--text-1); }
        .btn-grant {
          display: inline-flex; align-items: center; gap: 5px;
          background: var(--bg-4); border: 1px solid var(--border);
          color: var(--ocean); font-size: 12.5px; font-weight: 700;
          padding: 7px 13px; border-radius: 99px; cursor: pointer;
          transition: background 0.12s, border-color 0.12s;
        }
        .btn-grant:hover { background: rgba(14,110,164,0.08); border-color: var(--ocean); }
        .btn-wa {
          display: inline-flex; align-items: center; gap: 5px;
          background: rgba(37,211,102,0.12); border: 1px solid rgba(37,211,102,0.32);
          color: #1faa52; font-size: 12.5px; font-weight: 700;
          padding: 7px 13px; border-radius: 99px; cursor: pointer; text-decoration: none;
          transition: background 0.12s;
        }
        .btn-wa:hover { background: rgba(37,211,102,0.22); }
        .btn-wa-off {
          display: inline-flex; align-items: center; gap: 5px;
          background: var(--bg-3); border: 1px dashed var(--border);
          color: var(--text-3); font-size: 12px; font-weight: 600;
          padding: 7px 13px; border-radius: 99px; cursor: not-allowed;
        }
        .sort-bar { display: none; align-items: center; gap: 8px; margin-bottom: 12px; flex-wrap: wrap; }
        .sort-bar-label { font-size: 12px; font-weight: 700; color: var(--text-3); text-transform: uppercase; letter-spacing: 0.06em; }
        .sort-chip {
          display: inline-flex; align-items: center; gap: 2px;
          background: var(--bg-3); border: 1px solid var(--border); color: var(--text-2);
          font-size: 13px; font-weight: 700; padding: 8px 14px; border-radius: 99px; cursor: pointer;
        }
        .sort-chip.active { background: rgba(14,110,164,0.1); border-color: var(--ocean); color: var(--ocean); }
        .credit-cards { display: none; }
        .credit-card { padding: 14px 15px; }
        .cc-head { display: flex; align-items: center; gap: 11px; }
        .cc-avatar { width: 40px; height: 40px; border-radius: 50%; background: var(--bg-4); border: 1px solid var(--border); display: flex; align-items: center; justify-content: center; font-size: 15px; font-weight: 700; color: var(--ocean); flex-shrink: 0; }
        .cc-id { flex: 1; min-width: 0; }
        .cc-name { font-size: 14px; font-weight: 700; color: var(--text-1); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .cc-email { font-size: 12px; color: var(--text-2); margin-top: 1px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .cc-credits { display: flex; align-items: center; gap: 5px; flex-shrink: 0; }
        .cc-actions { display: flex; gap: 8px; margin-top: 13px; }
        .cc-btn { flex: 1; justify-content: center; padding-top: 10px; padding-bottom: 10px; font-size: 13px; }
        .credit-toast {
          position: fixed; bottom: 24px; left: 50%; transform: translateX(-50%);
          display: flex; align-items: center; gap: 8px;
          background: var(--bg-2); border: 1px solid var(--border);
          color: var(--text-1); font-size: 13px; font-weight: 600;
          padding: 12px 18px; border-radius: 12px; box-shadow: 0 8px 24px rgba(0,0,0,0.18);
          z-index: 60; max-width: 90vw;
        }
        @media (max-width: 720px) {
          .credit-table-wrap { display: none; }
          .credit-cards { display: flex; flex-direction: column; gap: 10px; }
          .sort-bar { display: flex; }
          .credit-search-wrap { width: 100%; }
          .credit-search-wrap input { width: 100% !important; }
        }
        @media (max-width: 640px) {
          .admin-page { padding: 20px 16px 48px; }
          .admin-title { font-size: 1.6rem; }
        }
      `}</style>
    </div>
  );
}

// ─── Modal: dar parafinas ──────────────────────────────────────────────────
function GrantModal({ customer, businessId, onClose, onGranted }: {
  customer: Customer;
  businessId: string;
  onClose: () => void;
  onGranted: (newBalance: number, delta: number) => void;
}) {
  const current = customer.creditBalance ?? 0;
  const [qty, setQty] = useState(1);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const valid = Number.isInteger(qty) && qty !== 0 && current + qty >= 0;
  const preview = current + (Number.isFinite(qty) ? qty : 0);

  async function confirm() {
    if (!valid || saving) return;
    setSaving(true);
    setError("");
    try {
      const newBalance = await grantCredits(businessId, customer.id, qty);
      onGranted(newBalance, qty);
    } catch (e) {
      console.error("[creditos] grant", e);
      setError("Não foi possível atualizar o saldo. Tente novamente.");
      setSaving(false);
    }
  }

  return (
    <div className="credit-overlay" onClick={onClose}>
      <div className="credit-modal card" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", marginBottom: "4px" }}>
          <h2 className="font-display" style={{ fontSize: "1.3rem", color: "var(--text-1)" }}>Dar parafinas</h2>
          <button onClick={onClose} style={{ background: "none", border: "none", color: "var(--text-3)", cursor: "pointer", padding: "2px" }} aria-label="Fechar">
            <X size={20} />
          </button>
        </div>

        <p style={{ fontSize: "13.5px", color: "var(--text-2)", marginBottom: "2px" }}>{customer.name || "Aluno"}</p>
        <p style={{ fontSize: "12px", color: "var(--text-3)", marginBottom: "18px" }}>{customer.email || "—"}</p>

        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", background: "var(--bg-3)", border: "1px solid var(--border)", borderRadius: "10px", padding: "12px 16px", marginBottom: "18px" }}>
          <span style={{ fontSize: "12.5px", color: "var(--text-2)" }}>Saldo atual</span>
          <span style={{ display: "inline-flex", alignItems: "center", gap: "5px" }}>
            <Ticket size={15} style={{ color: current > 0 ? "var(--teal-light)" : "var(--text-3)" }} />
            <span className="font-display" style={{ fontSize: "1.3rem", color: "var(--text-1)" }}>{current}</span>
          </span>
        </div>

        <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-3)", textTransform: "uppercase", letterSpacing: "0.06em" }}>Quantas parafinas</label>
        <div style={{ display: "flex", alignItems: "center", gap: "10px", marginTop: "8px", marginBottom: "6px", flexWrap: "wrap" }}>
          <button
            type="button"
            onClick={() => setQty((q) => q - 1)}
            className="qty-btn"
            aria-label="Diminuir"
          >
            <Minus size={16} weight="bold" />
          </button>
          <input
            type="number"
            value={Number.isFinite(qty) ? qty : ""}
            onChange={(e) => setQty(parseInt(e.target.value, 10))}
            className="warm-input"
            style={{ width: "90px", height: "42px", textAlign: "center", fontSize: "16px", fontWeight: 700 }}
          />
          <button
            type="button"
            onClick={() => setQty((q) => (Number.isFinite(q) ? q + 1 : 1))}
            className="qty-btn"
            aria-label="Aumentar"
          >
            <Plus size={16} weight="bold" />
          </button>
          <span style={{ fontSize: "12.5px", color: "var(--text-3)" }}>
            (use número negativo para remover)
          </span>
        </div>

        <p style={{ fontSize: "13px", color: "var(--text-2)", marginTop: "10px" }}>
          Novo saldo: <strong style={{ color: valid ? "var(--teal-light)" : "var(--red)" }}>{Number.isFinite(preview) ? preview : "—"}</strong>
        </p>

        {error && <p style={{ fontSize: "12.5px", color: "var(--red)", marginTop: "8px" }}>{error}</p>}

        <div style={{ display: "flex", gap: "10px", marginTop: "22px" }}>
          <button onClick={onClose} className="btn-outline" style={{ flex: 1 }} disabled={saving}>
            Cancelar
          </button>
          <button onClick={confirm} className="btn-primary" style={{ flex: 1, display: "inline-flex", alignItems: "center", justifyContent: "center", gap: "6px" }} disabled={!valid || saving}>
            {saving ? <CircleNotch size={16} className="ph-spin" /> : <Check size={16} weight="bold" />}
            Confirmar
          </button>
        </div>
      </div>

      <style>{`
        .credit-overlay {
          position: fixed; inset: 0; background: rgba(0,0,0,0.5);
          display: flex; align-items: center; justify-content: center;
          padding: 16px; z-index: 50;
        }
        .credit-modal { width: 100%; max-width: 400px; padding: 22px; }
        .qty-btn {
          width: 42px; height: 42px; flex-shrink: 0; border-radius: 10px;
          background: var(--bg-3); border: 1px solid var(--border);
          color: var(--text-1); cursor: pointer; display: flex;
          align-items: center; justify-content: center; transition: background 0.12s;
        }
        .qty-btn:hover { background: var(--bg-4); }
        .ph-spin { animation: ph-spin 0.9s linear infinite; }
        @keyframes ph-spin { to { transform: rotate(360deg); } }
      `}</style>
    </div>
  );
}
