"use client";

import { Menu, ShoppingBag, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { useCart } from "@/components/store/CartProvider";
import { useCustomerAuth } from "@/context/AuthContext";

export function Navbar() {
  const [menuOpen, setMenuOpen] = useState(false);
  const { cartCount, openCart } = useCart();
  const { user } = useCustomerAuth();
  const pathname = usePathname();

  return (
    <>
      <nav className="navigation">
        <Link className="wordmark" href="/" aria-label="Maison Ambre home">
          <span className="wordmark-main">MAISON AMBRE</span>
          <span className="wordmark-sub">Paris · Fragrance House</span>
        </Link>

        <div className="nav-links">
          <Link href="/" className={pathname === "/" ? "nav-active" : undefined}>
            Atelier
          </Link>
          <Link
            href="/products"
            className={pathname?.startsWith("/products") ? "nav-active" : undefined}
          >
            Collection
          </Link>
          <Link href="/#story">Our Story</Link>
          <Link href="/#notes">The Notes</Link>
          {user ? (
            <Link
              href="/account"
              className={pathname?.startsWith("/account") ? "nav-active" : undefined}
            >
              Account
            </Link>
          ) : (
            <>
              <Link href="/login" className={pathname === "/login" ? "nav-active" : undefined}>
                Login
              </Link>
              <Link
                href="/register"
                className={pathname === "/register" ? "nav-active" : undefined}
              >
                Register
              </Link>
            </>
          )}
        </div>

        <div className="nav-actions">
          <button
            type="button"
            className="menu-toggle"
            onClick={() => setMenuOpen((open) => !open)}
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            aria-expanded={menuOpen}
          >
            {menuOpen ? <X size={18} /> : <Menu size={18} />}
          </button>
          <button
            type="button"
            className="bag-button"
            onClick={openCart}
            aria-label={`Open bag, ${cartCount} items`}
          >
            <ShoppingBag size={16} strokeWidth={1.4} />
            <span>Bag</span>
            <span className="bag-count">{cartCount.toString().padStart(2, "0")}</span>
          </button>
        </div>
      </nav>

      {menuOpen && (
        <div className="mobile-menu">
          <Link href="/" onClick={() => setMenuOpen(false)}>
            Atelier Showcase
          </Link>
          <Link href="/products" onClick={() => setMenuOpen(false)}>
            Fragrance Collection
          </Link>
          <Link href="/#story" onClick={() => setMenuOpen(false)}>
            Our Story
          </Link>
          <Link href="/#notes" onClick={() => setMenuOpen(false)}>
            The Notes
          </Link>
          {user ? (
            <Link href="/account" onClick={() => setMenuOpen(false)}>
              Account
            </Link>
          ) : (
            <>
              <Link href="/login" onClick={() => setMenuOpen(false)}>
                Login
              </Link>
              <Link href="/register" onClick={() => setMenuOpen(false)}>
                Register
              </Link>
            </>
          )}
        </div>
      )}
    </>
  );
}
