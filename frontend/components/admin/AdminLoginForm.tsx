"use client";

import { ArrowRight, Eye, EyeOff, ShieldCheck } from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import authStyles from "@/components/account/AuthPages.module.css";
import { apiFetch } from "@/services/api";

const AuthShowcase3D = dynamic(
  () => import("@/components/3d/AuthShowcase3D").then((m) => m.AuthShowcase3D),
  { ssr: false },
);

export function AdminLoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);

  const [challengeToken, setChallengeToken] = useState<string | null>(null);
  const [totpCode, setTotpCode] = useState("");

  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await apiFetch<{
        requires2FA?: boolean;
        challengeToken?: string;
        error?: string;
      }>("/api/admin/auth/login", {
        method: "POST",
        body: JSON.stringify({ email: email.trim(), password, rememberMe }),
      });
      if (!res.ok) {
        if (res.status >= 502 || res.status === 408) {
          setError(
            res.data.error ??
              "Authentication server is temporarily unavailable. Please wait a moment and try again.",
          );
        } else {
          setError(res.data.error ?? "Authentication failed.");
        }
        return;
      }
      if (res.data.requires2FA && res.data.challengeToken) {
        setChallengeToken(res.data.challengeToken);
        return;
      }
      router.push("/admin/dashboard");
      router.refresh();
    } catch {
      setError("Network error while signing in.");
    } finally {
      setBusy(false);
    }
  };

  const handleVerify2FA = async (e: FormEvent) => {
    e.preventDefault();
    if (!challengeToken) return;
    setBusy(true);
    setError(null);
    try {
      const res = await apiFetch<{ error?: string }>("/api/admin/auth/verify-2fa", {
        method: "POST",
        body: JSON.stringify({ challengeToken, code: totpCode.trim() }),
      });
      if (!res.ok) {
        setError(res.data.error ?? "Two-factor verification failed.");
        return;
      }
      router.push("/admin/dashboard");
      router.refresh();
    } catch {
      setError("Network error during 2FA verification.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={authStyles.authPage}>
      <main className={authStyles.authMain} style={{ paddingTop: "clamp(36px, 5vw, 72px)" }}>
        <section className={authStyles.showcaseColumn} aria-label="Atelier Administration 3D Bottle">
          <span className={authStyles.showcaseBrandTag}>MAISON AMBRE · ADMINISTRATION</span>
          <AuthShowcase3D variant="admin" />
        </section>

        <section className={authStyles.formColumn}>
          <p className={authStyles.eyebrow}>PRIVATE ATELIER PORTAL</p>
          <h1 className={authStyles.heading}>
            {challengeToken ? (
              <>
                Two-Factor <em>Check.</em>
              </>
            ) : (
              <>
                Atelier <em>Sign In.</em>
              </>
            )}
          </h1>
          <p className={authStyles.subtitle}>
            {challengeToken
              ? "Enter the 6-digit code from your authenticator app or an emergency recovery code."
              : "Restricted exclusively to authorized Maison Ambre administrators for catalog, 3D asset, and order management."}
          </p>

          {!challengeToken ? (
            <form onSubmit={handleSubmit} className={authStyles.form} noValidate>
              <div className={authStyles.fieldGroup}>
                <label className={authStyles.fieldLabel} htmlFor="admin-email">
                  Administrator Email
                </label>
                <div className={authStyles.inputShell}>
                  <input
                    id="admin-email"
                    className={authStyles.inputField}
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Enter administrator email"
                  />
                </div>
              </div>

              <div className={authStyles.fieldGroup}>
                <label className={authStyles.fieldLabel} htmlFor="admin-password">
                  Password
                </label>
                <div className={authStyles.inputShell}>
                  <input
                    id="admin-password"
                    className={authStyles.inputField}
                    type={showPassword ? "text" : "password"}
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter administrator password"
                  />
                  <button
                    type="button"
                    className={authStyles.eyeToggle}
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                  >
                    {showPassword ? <EyeOff size={16} strokeWidth={1.5} /> : <Eye size={16} strokeWidth={1.5} />}
                  </button>
                </div>
              </div>

              <div className={authStyles.utilityRow}>
                <label className={authStyles.checkboxLabel}>
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                  />
                  <span>Keep atelier session active</span>
                </label>
              </div>

              {error && <div className={authStyles.errorBanner} role="alert">{error}</div>}

              <button type="submit" className={authStyles.submitPill} disabled={busy}>
                <span>{busy ? "Verifying Credentials..." : "Enter Administration"}</span>
                <ArrowRight size={15} strokeWidth={1.6} />
              </button>
            </form>
          ) : (
            <form onSubmit={handleVerify2FA} className={authStyles.form} noValidate>
              <div className={authStyles.fieldGroup}>
                <label className={authStyles.fieldLabel} htmlFor="admin-totp">
                  6-Digit Code or Recovery Code
                </label>
                <div className={authStyles.inputShell}>
                  <input
                    id="admin-totp"
                    className={authStyles.inputField}
                    type="text"
                    required
                    autoFocus
                    value={totpCode}
                    onChange={(e) => setTotpCode(e.target.value)}
                    placeholder="000000 or ABCD-EF12"
                  />
                </div>
              </div>

              {error && <div className={authStyles.errorBanner} role="alert">{error}</div>}

              <button type="submit" className={authStyles.submitPill} disabled={busy}>
                <ShieldCheck size={16} />
                <span>{busy ? "Validating..." : "Verify & Enter Dashboard"}</span>
              </button>

              <button
                type="button"
                className={authStyles.editorialLink}
                style={{ background: "none", border: 0, textAlign: "left", padding: "6px 0", fontSize: "12px" }}
                onClick={() => {
                  setChallengeToken(null);
                  setTotpCode("");
                  setError(null);
                }}
              >
                Use a different administrator account
              </button>
            </form>
          )}

          <div className={authStyles.switchFooter}>
            <span>Public fragrance showroom</span>
            <Link href="/" className={authStyles.editorialLink}>
              Return to Storefront
            </Link>
          </div>
        </section>
      </main>
    </div>
  );
}
