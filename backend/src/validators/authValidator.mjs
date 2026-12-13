import { HttpError } from "../utils/httpError.mjs";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateRegister(body) {
  if (!body || typeof body !== "object") {
    throw new HttpError(400, "Invalid request body.");
  }
  // Reject explicit privilege escalation attempts cleanly
  if (body.role !== undefined && String(body.role).toUpperCase() !== "USER") {
    throw new HttpError(403, "Public registration can only create standard customer (USER) accounts.");
  }

  const email = String(body.email || "").trim().toLowerCase();
  const password = String(body.password || "");
  const confirmPassword = body.confirmPassword !== undefined ? String(body.confirmPassword) : undefined;
  const name = String(body.name || "").trim();
  const phone = String(body.phone || "").trim();

  if (name.length < 2) throw new HttpError(400, "Please enter your full name.");
  if (!EMAIL_RE.test(email)) throw new HttpError(400, "Please enter a valid email address.");
  if (password.length < 8) throw new HttpError(400, "Password must be at least 8 characters long.");
  if (confirmPassword !== undefined && password !== confirmPassword) {
    throw new HttpError(400, "Password and confirm password do not match.");
  }

  return { email, password, name, phone };
}

export function validateLogin(body) {
  const email = String(body?.email || "").trim().toLowerCase();
  const password = String(body?.password || "");
  const rememberMe = Boolean(body?.rememberMe);
  if (!EMAIL_RE.test(email) || !password) {
    throw new HttpError(400, "Valid email and password are required.");
  }
  return { email, password, rememberMe };
}

export function validateForgotPassword(body) {
  const email = String(body?.email || "").trim().toLowerCase();
  if (!EMAIL_RE.test(email)) {
    throw new HttpError(400, "Please enter a valid email address.");
  }
  return { email };
}

export function validateResetPassword(body) {
  const token = String(body?.token || "").trim();
  const password = String(body?.password || "");
  if (!token || token.length < 16) throw new HttpError(400, "Invalid reset token.");
  if (password.length < 8) throw new HttpError(400, "New password must be at least 8 characters long.");
  return { token, password };
}
