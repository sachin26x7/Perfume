"use client";

import { KeyRound, LogOut, ShieldAlert, ShieldCheck } from "lucide-react";
import { useState, type FormEvent } from "react";
import { apiFetch } from "@/services/api";
import type { AdminSecurityOverview } from "@/services/types";
import styles from "./Admin.module.css";

export function SecurityManager({
  initialOverview,
}: {
  initialOverview: AdminSecurityOverview;
}) {
  const [overview, setOverview] = useState<AdminSecurityOverview>(initialOverview);
  const [setupData, setSetupData] = useState<{
    qrDataUrl: string;
    manualSecret: string;
  } | null>(null);
  const [verifyCode, setVerifyCode] = useState("");
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);

  const [disablePassword, setDisablePassword] = useState("");
  const [disableCode, setDisableCode] = useState("");
  const [showDisableForm, setShowDisableForm] = useState(false);

  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const refreshSecurity = async () => {
    const res = await apiFetch<AdminSecurityOverview>("/api/admin/security");
    if (res.ok && res.data.activeSessions) {
      setOverview(res.data);
    }
  };

  const handleStart2FASetup = async () => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiFetch<{ qrDataUrl?: string; manualSecret?: string; error?: string }>(
        "/api/admin/security/2fa/setup",
        { method: "POST" },
      );
      if (!res.ok || !res.data.qrDataUrl || !res.data.manualSecret) {
        setError(res.data.error ?? "Unable to start 2FA setup.");
        return;
      }
      setSetupData({
        qrDataUrl: res.data.qrDataUrl,
        manualSecret: res.data.manualSecret,
      });
    } finally {
      setBusy(false);
    }
  };

  const handleConfirm2FA = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await apiFetch<{ enabled?: boolean; recoveryCodes?: string[]; error?: string }>(
        "/api/admin/security/2fa/verify-setup",
        {
          method: "POST",
          body: JSON.stringify({ code: verifyCode.trim() }),
        },
      );
      if (!res.ok || !res.data.enabled) {
        setError(res.data.error ?? "Invalid verification code.");
        return;
      }
      setSetupData(null);
      setVerifyCode("");
      setRecoveryCodes(res.data.recoveryCodes || []);
      setNotice("Two-Factor Authentication enabled. Save your recovery codes below.");
      await refreshSecurity();
    } finally {
      setBusy(false);
    }
  };

  const handleDisable2FA = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await apiFetch<{ enabled?: boolean; error?: string }>(
        "/api/admin/security/2fa/disable",
        {
          method: "POST",
          body: JSON.stringify({ password: disablePassword, code: disableCode.trim() }),
        },
      );
      if (!res.ok) {
        setError(res.data.error ?? "Unable to disable 2FA.");
        return;
      }
      setShowDisableForm(false);
      setDisablePassword("");
      setDisableCode("");
      setRecoveryCodes(null);
      setNotice("Two-Factor Authentication disabled.");
      await refreshSecurity();
    } finally {
      setBusy(false);
    }
  };

  const handleRevokeOthers = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await apiFetch<{ revokedCount?: number; error?: string }>(
        "/api/admin/security/sessions/revoke-others",
        { method: "POST" },
      );
      if (!res.ok) {
        setError(res.data.error ?? "Unable to revoke other sessions.");
        return;
      }
      setNotice(`Revoked ${res.data.revokedCount ?? 0} other active session(s).`);
      await refreshSecurity();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <div className={styles.pageHeader}>
        <div>
          <p className={styles.pageEyebrow}>ADMINISTRATOR SECURITY & ACCESS AUDIT</p>
          <h1 className={styles.pageTitle}>Security & 2FA</h1>
        </div>
        <button
          type="button"
          className={styles.secondaryBtn}
          disabled={busy}
          onClick={() => void handleRevokeOthers()}
        >
          <LogOut size={14} /> Log Out All Other Sessions
        </button>
      </div>

      {notice && <p className={styles.successText} style={{ marginBottom: "16px" }}>{notice}</p>}
      {error && <p className={styles.errorText} style={{ marginBottom: "16px" }}>{error}</p>}

      {/* 2FA Card */}
      <div className={styles.panel} style={{ padding: "24px", marginBottom: "24px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px" }}>
          <div>
            <p className={styles.pageEyebrow}>TOTP AUTHENTICATION APP</p>
            <h2 className={styles.panelTitle}>Two-Factor Authentication</h2>
          </div>
          <span
            className={`${styles.statusPill} ${
              overview.twoFactorEnabled ? styles.statusOk : styles.statusDanger
            }`}
          >
            {overview.twoFactorEnabled
              ? `Enabled (${overview.recoveryCodesRemaining} recovery codes left)`
              : "Not Enabled"}
          </span>
        </div>

        <p style={{ marginTop: "10px", fontSize: "13px", color: "#9c9180" }}>
          Protect administrative logins with a time-based 6-digit code from Google Authenticator, 1Password, or Authy.
        </p>

        {!overview.twoFactorEnabled && !setupData && (
          <div style={{ marginTop: "16px" }}>
            <button
              type="button"
              className={styles.primaryBtn}
              disabled={busy}
              onClick={() => void handleStart2FASetup()}
            >
              <ShieldCheck size={15} /> Configure 2FA QR Code
            </button>
          </div>
        )}

        {setupData && (
          <div style={{ marginTop: "20px", display: "grid", gridTemplateColumns: "auto minmax(0, 1fr)", gap: "24px", alignItems: "center" }}>
            <img
              src={setupData.qrDataUrl}
              alt="Scan TOTP QR code with authenticator app"
              width={180}
              height={180}
              style={{ borderRadius: "10px", border: "1px solid rgba(201,166,107,0.35)" }}
            />
            <form onSubmit={handleConfirm2FA} style={{ display: "grid", gap: "12px", maxWidth: "360px" }}>
              <div style={{ fontSize: "12px", color: "#c9bfb0" }}>
                Manual key: <code style={{ color: "#e6c78d" }}>{setupData.manualSecret}</code>
              </div>
              <div className={styles.field}>
                <label>Enter 6-Digit Verification Code</label>
                <input
                  className={styles.input}
                  required
                  value={verifyCode}
                  onChange={(e) => setVerifyCode(e.target.value)}
                  placeholder="123456"
                />
              </div>
              <div style={{ display: "flex", gap: "10px" }}>
                <button type="submit" className={styles.primaryBtn} disabled={busy}>
                  Verify & Activate
                </button>
                <button type="button" className={styles.secondaryBtn} onClick={() => setSetupData(null)}>
                  Cancel
                </button>
              </div>
            </form>
          </div>
        )}

        {recoveryCodes && recoveryCodes.length > 0 && (
          <div style={{ marginTop: "20px", padding: "16px", borderRadius: "10px", border: "1px solid rgba(201,166,107,0.4)", background: "#171411" }}>
            <p className={styles.pageEyebrow}>SINGLE-USE EMERGENCY RECOVERY CODES (SAVE NOW)</p>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(120px, 1fr))", gap: "8px", marginTop: "8px", fontFamily: "monospace", color: "#f3ead9" }}>
              {recoveryCodes.map((c) => (
                <span key={c}>{c}</span>
              ))}
            </div>
          </div>
        )}

        {overview.twoFactorEnabled && !showDisableForm && (
          <div style={{ marginTop: "16px" }}>
            <button
              type="button"
              className={styles.dangerBtn}
              onClick={() => setShowDisableForm(true)}
            >
              <KeyRound size={13} /> Disable 2FA
            </button>
          </div>
        )}

        {showDisableForm && (
          <form onSubmit={handleDisable2FA} className={styles.formGrid} style={{ marginTop: "18px", maxWidth: "560px" }}>
            <div className={styles.field}>
              <label>Current Password</label>
              <input
                type="password"
                className={styles.input}
                required
                value={disablePassword}
                onChange={(e) => setDisablePassword(e.target.value)}
              />
            </div>
            <div className={styles.field}>
              <label>Current 2FA or Recovery Code</label>
              <input
                className={styles.input}
                required
                value={disableCode}
                onChange={(e) => setDisableCode(e.target.value)}
              />
            </div>
            <div className={styles.fieldFull} style={{ display: "flex", gap: "10px" }}>
              <button type="submit" className={styles.dangerBtn} disabled={busy}>
                Confirm Disable 2FA
              </button>
              <button type="button" className={styles.secondaryBtn} onClick={() => setShowDisableForm(false)}>
                Cancel
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Active Sessions */}
      <div className={styles.panel} style={{ marginBottom: "24px" }}>
        <div className={styles.panelHeader}>
          <h2 className={styles.panelTitle}>Active Admin Sessions ({overview.activeSessions.length})</h2>
        </div>
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Session</th>
                <th>IP Address</th>
                <th>Client / User Agent</th>
                <th>Last Active</th>
                <th>Expires</th>
              </tr>
            </thead>
            <tbody>
              {overview.activeSessions.map((s) => (
                <tr key={s.id}>
                  <td>
                    <span className={`${styles.statusPill} ${s.isCurrent ? styles.statusOk : ""}`}>
                      {s.isCurrent ? "Current Session" : s.id.slice(0, 8)}
                    </span>
                  </td>
                  <td>{s.ipAddress}</td>
                  <td style={{ maxWidth: "280px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {s.userAgent}
                  </td>
                  <td style={{ fontSize: "11px", color: "#9c9180" }}>{new Date(s.lastActiveAt).toLocaleString()}</td>
                  <td style={{ fontSize: "11px", color: "#9c9180" }}>{new Date(s.expiresAt).toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Login History & Failed Attempts */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(340px, 1fr))", gap: "20px" }}>
        <div className={styles.panel}>
          <div className={styles.panelHeader}>
            <h2 className={styles.panelTitle}>Recent Admin Logins</h2>
          </div>
          <div className={styles.tableWrap}>
            {overview.loginHistory.length === 0 ? (
              <p style={{ padding: "20px", color: "#9c9180", fontSize: "13px" }}>No logins recorded.</p>
            ) : (
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>Account</th>
                    <th>IP</th>
                    <th>Timestamp</th>
                  </tr>
                </thead>
                <tbody>
                  {overview.loginHistory.map((ev) => (
                    <tr key={ev.id}>
                      <td>{ev.email}</td>
                      <td>{ev.ipAddress}</td>
                      <td style={{ fontSize: "11px", color: "#9c9180" }}>
                        {new Date(ev.createdAt).toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>

        <div className={styles.panel}>
          <div className={styles.panelHeader}>
            <h2 className={styles.panelTitle}>
              <ShieldAlert size={18} style={{ verticalAlign: "text-bottom", marginRight: "8px", color: "#e6b87d" }} />
              Failed Attempts & Security Events
            </h2>
          </div>
          <div className={styles.tableWrap}>
            {overview.recentEvents.length === 0 ? (
              <p style={{ padding: "20px", color: "#9c9180", fontSize: "13px" }}>No security events recorded.</p>
            ) : (
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>Event</th>
                    <th>Email / IP</th>
                    <th>Time</th>
                  </tr>
                </thead>
                <tbody>
                  {overview.recentEvents.slice(0, 15).map((ev) => (
                    <tr key={ev.id}>
                      <td>
                        <span
                          className={`${styles.statusPill} ${
                            ev.eventType.includes("FAILED") || ev.eventType.includes("LOCKOUT") || ev.eventType.includes("REUSE")
                              ? styles.statusDanger
                              : styles.statusOk
                          }`}
                        >
                          {ev.eventType}
                        </span>
                      </td>
                      <td>
                        <div>{ev.email || "—"}</div>
                        <div style={{ fontSize: "11px", color: "#9c9180" }}>{ev.ipAddress}</div>
                      </td>
                      <td style={{ fontSize: "11px", color: "#9c9180" }}>
                        {new Date(ev.createdAt).toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
