"use client";

import { ArrowRight, Eye, EyeOff } from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { Navbar } from "@/components/layout/Navbar";
import { useCustomerAuth } from "@/context/AuthContext";
import { apiFetch } from "@/services/api";
import styles from "./AuthPages.module.css";

const AuthShowcase3D = dynamic(
  () => import("@/components/3d/AuthShowcase3D").then((m) => m.AuthShowcase3D),
  {
    ssr: false,
    loading: () => (
      <div
        style={{
          height: "100%",
          display: "grid",
          placeItems: "center",
          color: "#b79c6b",
          fontFamily: '"Italiana", serif',
          fontSize: "15px",
          letterSpacing: "0.08em",
        }}
      >
        Preparing atelier flacon...
      </div>
    ),
  },
);

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function resolvePostAuthDestination(nextTarget?: string): string {
  if (!nextTarget) return "/";
  if (nextTarget === "checkout") return "/?checkout=1";
  if (nextTarget.startsWith("/") && !nextTarget.startsWith("//")) return nextTarget;
  return "/";
}

function buildAuthHref(basePath: "/login" | "/register", nextTarget?: string): string {
  if (!nextTarget) return basePath;
  return `${basePath}?next=${encodeURIComponent(nextTarget)}`;
}

export function CustomerLoginView({ nextTarget }: { nextTarget?: string }) {
  const router = useRouter();
  const { user, loading, refreshUser } = useCustomerAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const redirectDest = resolvePostAuthDestination(nextTarget);
  const registerHref = buildAuthHref("/register", nextTarget);
  const loginHref = buildAuthHref("/login", nextTarget);

  useEffect(() => {
    if (!loading && user) {
      router.replace(redirectDest);
    }
  }, [loading, user, router, redirectDest]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!EMAIL_RE.test(email.trim())) {
      setError("Please enter a valid email address.");
      return;
    }
    if (!password) {
      setError("Please enter your password.");
      return;
    }

    setBusy(true);
    try {
      const res = await apiFetch<{ user?: { id: string } }>("/api/auth/login", {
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
          setError(res.data.error ?? "Invalid email or password.");
        }
        return;
      }
      await refreshUser();
      router.push(redirectDest);
      router.refresh();
    } catch {
      setError("Network error while signing in. Please verify your connection.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={styles.authPage}>
      <Navbar />
      <main className={styles.authMain}>
        <section className={styles.showcaseColumn} aria-label="Interactive 3D Fragrance Preview">
          <span className={styles.showcaseBrandTag}>MAISON AMBRE · PARIS</span>
          <AuthShowcase3D variant="login" />
        </section>

        <section className={styles.formColumn}>
          <div className={styles.modeTabs} role="tablist" aria-label="Authentication mode">
            <Link href={loginHref} className={`${styles.modeTab} ${styles.modeTabActive}`} role="tab" aria-selected="true">
              Sign In
            </Link>
            <Link href={registerHref} className={styles.modeTab} role="tab" aria-selected="false">
              Create Account
            </Link>
          </div>

          <p className={styles.eyebrow}>CLIENT ATELIER ACCESS</p>
          <h1 className={styles.heading}>
            Welcome <em>Back.</em>
          </h1>
          <p className={styles.subtitle}>
            {nextTarget === "checkout"
              ? "Please login or create an account to continue with your purchase."
              : "Enter your private salon to manage your wishlist, saved residences, and curated acquisitions."}
          </p>

          <form onSubmit={handleSubmit} className={styles.form} noValidate>
            <div className={styles.fieldGroup}>
              <label className={styles.fieldLabel} htmlFor="login-email">
                Email Address
              </label>
              <div className={styles.inputShell}>
                <input
                  id="login-email"
                  className={styles.inputField}
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="client@example.com"
                />
              </div>
            </div>

            <div className={styles.fieldGroup}>
              <label className={styles.fieldLabel} htmlFor="login-password">
                Password
              </label>
              <div className={styles.inputShell}>
                <input
                  id="login-password"
                  className={styles.inputField}
                  type={showPassword ? "text" : "password"}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                />
                <button
                  type="button"
                  className={styles.eyeToggle}
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? <EyeOff size={16} strokeWidth={1.5} /> : <Eye size={16} strokeWidth={1.5} />}
                </button>
              </div>
            </div>

            <div className={styles.utilityRow}>
              <label className={styles.checkboxLabel}>
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                />
                <span>Remember me for 30 days</span>
              </label>
              <Link href="/forgot-password" className={styles.editorialLink}>
                Forgot password?
              </Link>
            </div>

            {error && <div className={styles.errorBanner} role="alert">{error}</div>}

            <button type="submit" className={styles.submitPill} disabled={busy}>
              <span>{busy ? "Signing In..." : "Enter the Salon"}</span>
              <ArrowRight size={15} strokeWidth={1.6} />
            </button>
          </form>

          <div className={styles.switchFooter}>
            <span>New to Maison Ambre?</span>
            <Link href={registerHref} className={styles.editorialLink}>
              Create a Private Account
            </Link>
          </div>
        </section>
      </main>
    </div>
  );
}

export function CustomerRegisterView({ nextTarget }: { nextTarget?: string }) {
  const router = useRouter();
  const { user, loading, refreshUser } = useCustomerAuth();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const redirectDest = resolvePostAuthDestination(nextTarget);
  const loginHref = buildAuthHref("/login", nextTarget);
  const registerHref = buildAuthHref("/register", nextTarget);

  useEffect(() => {
    if (!loading && user) {
      router.replace(redirectDest);
    }
  }, [loading, user, router, redirectDest]);

  const passwordsMismatch =
    confirmPassword.length > 0 && password !== confirmPassword;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMessage(null);

    if (name.trim().length < 2) {
      setError("Please enter your full name.");
      return;
    }
    if (!EMAIL_RE.test(email.trim())) {
      setError("Please enter a valid email address.");
      return;
    }
    if (password.length < 8) {
      setError("Password must be at least 8 characters long.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Password and confirm password do not match.");
      return;
    }

    setBusy(true);
    try {
      const res = await apiFetch("/api/auth/register", {
        method: "POST",
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          password,
          confirmPassword,
        }),
      });
      if (!res.ok) {
        if (res.status === 409) {
          setError(res.data.error ?? "An account with this email already exists.");
        } else if (res.status >= 502 || res.status === 408) {
          setError(
            res.data.error ??
              "Authentication server is temporarily unavailable. Please try again in a moment.",
          );
        } else {
          setError(res.data.error ?? "Registration failed. Please check your details.");
        }
        return;
      }
      setSuccessMessage("Registration successful — preparing your Maison Ambre profile...");
      await refreshUser();
      router.push(redirectDest);
      router.refresh();
    } catch {
      setError("Network error during registration. Please check your connection.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={styles.authPage}>
      <Navbar />
      <main className={styles.authMain}>
        <section className={styles.showcaseColumn} aria-label="Interactive 3D Fragrance Preview">
          <span className={styles.showcaseBrandTag}>MAISON AMBRE · PARIS</span>
          <AuthShowcase3D variant="register" />
        </section>

        <section className={styles.formColumn}>
          <div className={styles.modeTabs} role="tablist" aria-label="Authentication mode">
            <Link href={loginHref} className={styles.modeTab} role="tab" aria-selected="false">
              Sign In
            </Link>
            <Link href={registerHref} className={`${styles.modeTab} ${styles.modeTabActive}`} role="tab" aria-selected="true">
              Create Account
            </Link>
          </div>

          <p className={styles.eyebrow}>PRIVATE CLIENT REGISTRATION</p>
          <h1 className={styles.heading}>
            Join the <em>Maison.</em>
          </h1>
          <p className={styles.subtitle}>
            {nextTarget === "checkout"
              ? "Please login or create an account to continue with your purchase."
              : "Create your client profile for personal curation, fragrance wishlists, and bespoke checkout."}
          </p>

          <form onSubmit={handleSubmit} className={styles.form} noValidate>
            <div className={styles.fieldGroup}>
              <label className={styles.fieldLabel} htmlFor="reg-name">
                Full Name
              </label>
              <div className={styles.inputShell}>
                <input
                  id="reg-name"
                  className={styles.inputField}
                  type="text"
                  required
                  autoComplete="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Camille Laurent"
                />
              </div>
            </div>

            <div className={styles.fieldGroup}>
              <label className={styles.fieldLabel} htmlFor="reg-email">
                Email Address
              </label>
              <div className={styles.inputShell}>
                <input
                  id="reg-email"
                  className={styles.inputField}
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="client@example.com"
                />
              </div>
            </div>

            <div className={styles.fieldGroup}>
              <label className={styles.fieldLabel} htmlFor="reg-password">
                Password
              </label>
              <div className={styles.inputShell}>
                <input
                  id="reg-password"
                  className={styles.inputField}
                  type={showPassword ? "text" : "password"}
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 8 characters"
                />
                <button
                  type="button"
                  className={styles.eyeToggle}
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? <EyeOff size={16} strokeWidth={1.5} /> : <Eye size={16} strokeWidth={1.5} />}
                </button>
              </div>
              <p className={styles.fieldHint}>Use at least 8 characters for account security.</p>
            </div>

            <div className={styles.fieldGroup}>
              <label className={styles.fieldLabel} htmlFor="reg-confirm">
                Confirm Password
              </label>
              <div className={styles.inputShell}>
                <input
                  id="reg-confirm"
                  className={styles.inputField}
                  type={showConfirm ? "text" : "password"}
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter your password"
                />
                <button
                  type="button"
                  className={styles.eyeToggle}
                  onClick={() => setShowConfirm((v) => !v)}
                  aria-label={showConfirm ? "Hide confirm password" : "Show confirm password"}
                >
                  {showConfirm ? <EyeOff size={16} strokeWidth={1.5} /> : <Eye size={16} strokeWidth={1.5} />}
                </button>
              </div>
              {passwordsMismatch && (
                <p className={styles.fieldErrorHint}>Passwords do not match yet.</p>
              )}
            </div>

            {error && <div className={styles.errorBanner} role="alert">{error}</div>}
            {successMessage && (
              <div className={styles.successBanner} role="status">
                {successMessage}
              </div>
            )}

            <button type="submit" className={styles.submitPill} disabled={busy}>
              <span>{busy ? "Creating Account..." : "Create Account"}</span>
              <ArrowRight size={15} strokeWidth={1.6} />
            </button>
          </form>

          <div className={styles.switchFooter}>
            <span>Already a Maison member?</span>
            <Link href={loginHref} className={styles.editorialLink}>
              Sign In Instead
            </Link>
          </div>
        </section>
      </main>
    </div>
  );
}

export function CustomerForgotPasswordView() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [token, setToken] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [step, setStep] = useState<"request" | "reset" | "done">("request");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleRequest = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await apiFetch<{ message?: string; devResetToken?: string }>(
        "/api/auth/forgot-password",
        {
          method: "POST",
          body: JSON.stringify({ email: email.trim() }),
        },
      );
      if (!res.ok) {
        setError(res.data.error ?? "Unable to prepare password reset.");
        return;
      }
      setMessage(res.data.message ?? "Reset instructions prepared.");
      if (res.data.devResetToken) {
        setToken(res.data.devResetToken);
      }
      setStep("reset");
    } catch {
      setError("Network error while requesting password reset.");
    } finally {
      setBusy(false);
    }
  };

  const handleReset = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await apiFetch("/api/auth/reset-password", {
        method: "POST",
        body: JSON.stringify({ token, password: newPassword }),
      });
      if (!res.ok) {
        setError(res.data.error ?? "Unable to reset password.");
        return;
      }
      setStep("done");
    } catch {
      setError("Network error while resetting password.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={styles.authPage}>
      <Navbar />
      <main className={styles.authMain}>
        <section className={styles.showcaseColumn} aria-label="Interactive 3D Fragrance Preview">
          <span className={styles.showcaseBrandTag}>MAISON AMBRE · PARIS</span>
          <AuthShowcase3D variant="forgot" />
        </section>

        <section className={styles.formColumn}>
          <p className={styles.eyebrow}>CREDENTIAL RECOVERY</p>
          <h1 className={styles.heading}>
            Reset <em>Password.</em>
          </h1>
          <p className={styles.subtitle}>
            Recover secure access to your client dossier and order history.
          </p>

          {step === "request" && (
            <form onSubmit={handleRequest} className={styles.form}>
              <div className={styles.fieldGroup}>
                <label className={styles.fieldLabel} htmlFor="forgot-email">
                  Registered Email Address
                </label>
                <div className={styles.inputShell}>
                  <input
                    id="forgot-email"
                    className={styles.inputField}
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="client@example.com"
                  />
                </div>
              </div>
              {error && <div className={styles.errorBanner}>{error}</div>}
              <button type="submit" className={styles.submitPill} disabled={busy}>
                <span>{busy ? "Preparing..." : "Request Reset Token"}</span>
                <ArrowRight size={15} strokeWidth={1.6} />
              </button>
            </form>
          )}

          {step === "reset" && (
            <form onSubmit={handleReset} className={styles.form}>
              {message && <div className={styles.successBanner}>{message}</div>}
              <div className={styles.fieldGroup}>
                <label className={styles.fieldLabel} htmlFor="reset-token">
                  Reset Token
                </label>
                <div className={styles.inputShell}>
                  <input
                    id="reset-token"
                    className={styles.inputField}
                    type="text"
                    required
                    value={token}
                    onChange={(e) => setToken(e.target.value)}
                    placeholder="Paste reset token"
                  />
                </div>
              </div>
              <div className={styles.fieldGroup}>
                <label className={styles.fieldLabel} htmlFor="reset-pass">
                  New Password (min 8 characters)
                </label>
                <div className={styles.inputShell}>
                  <input
                    id="reset-pass"
                    className={styles.inputField}
                    type={showNewPassword ? "text" : "password"}
                    required
                    minLength={8}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Minimum 8 characters"
                  />
                  <button
                    type="button"
                    className={styles.eyeToggle}
                    onClick={() => setShowNewPassword((v) => !v)}
                    aria-label={showNewPassword ? "Hide password" : "Show password"}
                  >
                    {showNewPassword ? <EyeOff size={16} strokeWidth={1.5} /> : <Eye size={16} strokeWidth={1.5} />}
                  </button>
                </div>
              </div>
              {error && <div className={styles.errorBanner}>{error}</div>}
              <button type="submit" className={styles.submitPill} disabled={busy}>
                <span>{busy ? "Updating..." : "Update Password"}</span>
                <ArrowRight size={15} strokeWidth={1.6} />
              </button>
            </form>
          )}

          {step === "done" && (
            <div style={{ display: "grid", gap: "18px" }}>
              <div className={styles.successBanner}>
                Your password has been updated securely with bcrypt encryption.
              </div>
              <button
                type="button"
                className={styles.submitPill}
                onClick={() => router.push("/login")}
              >
                <span>Continue to Sign In</span>
                <ArrowRight size={15} strokeWidth={1.6} />
              </button>
            </div>
          )}

          <div className={styles.switchFooter}>
            <span>Remembered your credentials?</span>
            <Link href="/login" className={styles.editorialLink}>
              Return to Sign In
            </Link>
          </div>
        </section>
      </main>
    </div>
  );
}
