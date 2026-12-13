"use client";

import Link from "next/link";

export function Footer() {
  return (
    <footer className="footer">
      <Link className="wordmark footer-mark" href="/">
        <span className="wordmark-main">MAISON AMBRE</span>
        <span className="wordmark-sub">Paris · Fragrance House</span>
      </Link>
      <span className="footer-copy">
        A scent that stays. © {new Date().getFullYear()} Maison Ambre
      </span>
      <div>
        <Link href="/products">Collection</Link>
        <Link href="/#story">Philosophy</Link>
        <Link href="/admin/login">Atelier Admin</Link>
        <Link href="/#home">Back to top</Link>
      </div>
    </footer>
  );
}
