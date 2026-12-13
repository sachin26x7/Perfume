"use client";

import { Check, Minus, Plus, ShoppingBag, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { getPerfumePriceForSize, type PerfumeProduct } from "@/data/perfumes";
import { useCustomerAuth } from "@/context/AuthContext";
import { apiFetch } from "@/services/api";

export interface CartLine {
  product: PerfumeProduct;
  quantity: number;
  size: number;
}

interface CartContextValue {
  cart: CartLine[];
  cartCount: number;
  cartTotal: number;
  openCart: () => void;
  closeCart: () => void;
  addToCart: (
    product: PerfumeProduct,
    amount?: number,
    size?: number,
    openDrawer?: boolean,
  ) => void;
  startBuyNow: (product: PerfumeProduct, amount?: number, size?: number) => void;
  changeQuantity: (id: string, size: number, delta: number) => void;
}

const CartContext = createContext<CartContextValue | null>(null);

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) {
    throw new Error("useCart must be used within CartProvider");
  }
  return ctx;
}

export function CartProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [cart, setCart] = useState<CartLine[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);

  const [customerName, setCustomerName] = useState("");
  const [checkoutEmail, setCheckoutEmail] = useState("");
  const [shippingAddress, setShippingAddress] = useState("");
  const [couponInput, setCouponInput] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState<{
    code: string;
    discountAmount: number;
  } | null>(null);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [couponBusy, setCouponBusy] = useState(false);

  const [checkoutBusy, setCheckoutBusy] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [confirmedOrder, setConfirmedOrder] = useState<{
    orderNumber: string;
    total: number;
    discountAmount: number;
  } | null>(null);

  const { user: customerUser } = useCustomerAuth();

  useEffect(() => {
    if (customerUser) {
      setCheckoutEmail((prev) => prev || customerUser.email);
      setCustomerName((prev) => prev || customerUser.name);
    }
  }, [customerUser]);

  useEffect(() => {
    try {
      const saved = sessionStorage.getItem("maison-ambre-cart-v2");
      if (saved) {
        const parsed = JSON.parse(saved) as CartLine[];
        if (Array.isArray(parsed)) setCart(parsed);
      }
    } catch {
      // Ignore storage access errors
    }
  }, []);

  useEffect(() => {
    try {
      sessionStorage.setItem("maison-ambre-cart-v2", JSON.stringify(cart));
    } catch {
      // Ignore storage access errors
    }
  }, [cart]);

  const cartCount = useMemo(
    () => cart.reduce((total, line) => total + line.quantity, 0),
    [cart],
  );

  const cartTotal = useMemo(
    () =>
      cart.reduce(
        (total, line) =>
          total + getPerfumePriceForSize(line.product, line.size) * line.quantity,
        0,
      ),
    [cart],
  );

  const resetCheckoutState = useCallback(() => {
    setConfirmedOrder(null);
    setCheckoutError(null);
    setCouponError(null);
  }, []);

  const addToCart = useCallback(
    (
      product: PerfumeProduct,
      amount = 1,
      size = product.defaultSize,
      openDrawer = true,
    ) => {
      if (product.stock <= 0) return;
      setCart((current) => {
        const existing = current.find(
          (line) => line.product.id === product.id && line.size === size,
        );
        if (existing) {
          return current.map((line) =>
            line.product.id === product.id && line.size === size
              ? { ...line, quantity: Math.min(product.stock, line.quantity + amount) }
              : line,
          );
        }
        return [...current, { product, quantity: Math.min(product.stock, amount), size }];
      });
      setAppliedCoupon(null);
      if (openDrawer) setCartOpen(true);
    },
    [],
  );

  const startBuyNow = useCallback(
    (product: PerfumeProduct, amount = 1, size = product.defaultSize) => {
      if (product.stock <= 0) return;
      addToCart(product, amount, size, false);
      resetCheckoutState();
      setCheckoutOpen(true);
    },
    [addToCart, resetCheckoutState],
  );

  const changeQuantity = useCallback((id: string, size: number, delta: number) => {
    setCart((current) =>
      current
        .map((line) =>
          line.product.id === id && line.size === size
            ? {
                ...line,
                quantity: Math.min(line.product.stock, line.quantity + delta),
              }
            : line,
        )
        .filter((line) => line.quantity > 0),
    );
    setAppliedCoupon(null);
  }, []);

  const handleApplyCoupon = async () => {
    const code = couponInput.trim().toUpperCase();
    if (!code) return;
    setCouponBusy(true);
    setCouponError(null);
    try {
      const { ok, data } = await apiFetch<{
        valid?: boolean;
        code?: string;
        discountAmount?: number;
        reason?: string;
        error?: string;
      }>("/api/coupons/validate", {
        method: "POST",
        body: JSON.stringify({
          code,
          customerEmail: checkoutEmail,
          items: cart.map((line) => ({
            productId: line.product.id,
            size: line.size,
            quantity: line.quantity,
          })),
        }),
      });
      if (!ok || !data.valid || !data.code) {
        setAppliedCoupon(null);
        setCouponError(data.reason ?? data.error ?? "Unable to apply coupon.");
      } else {
        setAppliedCoupon({
          code: data.code,
          discountAmount: data.discountAmount ?? 0,
        });
      }
    } catch {
      setCouponError("Network error while validating coupon.");
    } finally {
      setCouponBusy(false);
    }
  };

  const handlePlaceOrder = async () => {
    setCheckoutBusy(true);
    setCheckoutError(null);
    try {
      const { ok, data } = await apiFetch<{
        error?: string;
        order?: { orderNumber: string; total: number; discountAmount: number };
      }>("/api/orders", {
        method: "POST",
        body: JSON.stringify({
          customerEmail: checkoutEmail,
          customerName,
          shippingAddress,
          couponCode: appliedCoupon?.code ?? "",
          items: cart.map((line) => ({
            productId: line.product.id,
            size: line.size,
            quantity: line.quantity,
          })),
        }),
      });
      if (!ok || !data.order) {
        setCheckoutError(data.error ?? "Unable to complete order.");
        return;
      }

      setConfirmedOrder(data.order);
      setCart([]);
      setAppliedCoupon(null);
      setCouponInput("");
      router.refresh();
    } catch {
      setCheckoutError("Network error while placing order.");
    } finally {
      setCheckoutBusy(false);
    }
  };

  const payableTotal = Math.max(
    0,
    Math.round((cartTotal - (appliedCoupon?.discountAmount ?? 0)) * 100) / 100,
  );

  return (
    <CartContext.Provider
      value={{
        cart,
        cartCount,
        cartTotal,
        openCart: () => setCartOpen(true),
        closeCart: () => setCartOpen(false),
        addToCart,
        startBuyNow,
        changeQuantity,
      }}
    >
      {children}

      {cartOpen && (
        <div
          className="overlay"
          onPointerDown={(e) => {
            if (e.target === e.currentTarget) setCartOpen(false);
          }}
        >
          <aside className="cart-drawer" onPointerDown={(e) => e.stopPropagation()}>
            <div className="drawer-heading">
              <div>
                <p className="eyebrow">YOUR SELECTION</p>
                <h2>
                  Your bag <span>({cartCount})</span>
                </h2>
              </div>
              <button
                type="button"
                className="icon-button"
                onClick={() => setCartOpen(false)}
                aria-label="Close bag"
              >
                <X size={20} />
              </button>
            </div>

            {cart.length === 0 ? (
              <div className="empty-cart">
                <ShoppingBag size={28} strokeWidth={1} />
                <p>Your bag is taking a moment.</p>
                <Link
                  href="/products"
                  className="text-link"
                  onClick={() => setCartOpen(false)}
                >
                  Explore the Collection
                </Link>
              </div>
            ) : (
              <>
                <div className="cart-lines">
                  {cart.map(({ product, quantity: lineQty, size }) => {
                    const unitPrice = getPerfumePriceForSize(product, size);
                    return (
                      <article className="cart-line" key={`${product.id}-${size}`}>
                        <div
                          className="cart-thumb"
                          style={{
                            background: `radial-gradient(circle at 50% 42%, ${product.accentColor}44, #181410 85%)`,
                            border: `1px solid ${product.accentColor}55`,
                            display: "grid",
                            placeItems: "center",
                            color: "#f2e5ce",
                            fontFamily: '"Italiana", serif',
                            fontSize: "24px",
                            letterSpacing: "0.08em",
                          }}
                        >
                          {product.brand.slice(0, 1)}
                        </div>
                        <div className="cart-line-info">
                          <span>{product.brand.toUpperCase()}</span>
                          <h3>{product.name}</h3>
                          <span>
                            {size} ml · €{unitPrice}
                          </span>
                          <div className="quantity-control">
                            <button
                              type="button"
                              onClick={() => changeQuantity(product.id, size, -1)}
                              aria-label={`Remove one ${product.name}`}
                            >
                              <Minus size={12} />
                            </button>
                            <span>{lineQty}</span>
                            <button
                              type="button"
                              onClick={() => changeQuantity(product.id, size, 1)}
                              aria-label={`Add one ${product.name}`}
                            >
                              <Plus size={12} />
                            </button>
                          </div>
                        </div>
                        <strong>€{unitPrice * lineQty}</strong>
                      </article>
                    );
                  })}
                </div>
                <div className="cart-summary">
                  <div>
                    <span>SUBTOTAL</span>
                    <strong>€{cartTotal}</strong>
                  </div>
                  <p>Shipping, taxes, and coupon codes applied at checkout.</p>
                  <button
                    type="button"
                    className="checkout-button"
                    onClick={() => {
                      setCartOpen(false);
                      resetCheckoutState();
                      setCheckoutOpen(true);
                    }}
                  >
                    Continue to Checkout
                  </button>
                  <span className="secure-note">
                    COMPLIMENTARY ATELIER PRESENTATION
                  </span>
                </div>
              </>
            )}
          </aside>
        </div>
      )}

      {checkoutOpen && (
        <div
          className="overlay modal-overlay"
          onPointerDown={(e) => {
            if (e.target === e.currentTarget) setCheckoutOpen(false);
          }}
        >
          <section
            className="product-modal checkout-modal"
            onPointerDown={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              className="icon-button modal-close"
              onClick={() => setCheckoutOpen(false)}
              aria-label="Close dialog"
            >
              <X size={20} />
            </button>
            <div className="checkout-content">
              <div className="checkout-icon">
                <Check size={19} />
              </div>
              <p className="eyebrow">ATELIER CHECKOUT</p>
              <h2>
                {confirmedOrder ? "Order Confirmed." : "Checkout, thoughtfully."}
              </h2>

              {confirmedOrder ? (
                <>
                  <p>
                    Thank you. Order <strong>{confirmedOrder.orderNumber}</strong> has been
                    recorded for €{confirmedOrder.total}
                    {confirmedOrder.discountAmount > 0
                      ? ` (saved €${confirmedOrder.discountAmount})`
                      : ""}
                    .
                  </p>
                  <button
                    className="checkout-button"
                    onClick={() => setCheckoutOpen(false)}
                  >
                    Return to Showroom
                  </button>
                </>
              ) : (
                <>
                  <p>
                    Enter your details and any invitation coupon code below to complete your
                    atelier order.
                  </p>

                  <label htmlFor="checkout-name">FULL NAME</label>
                  <input
                    id="checkout-name"
                    type="text"
                    placeholder="Camille Laurent"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                  />

                  <label htmlFor="checkout-email">EMAIL ADDRESS</label>
                  <input
                    id="checkout-email"
                    type="email"
                    placeholder="you@example.com"
                    value={checkoutEmail}
                    onChange={(e) => setCheckoutEmail(e.target.value)}
                  />

                  <label htmlFor="checkout-address">SHIPPING ADDRESS</label>
                  <input
                    id="checkout-address"
                    type="text"
                    placeholder="12 Rue Saint-Honoré, Paris"
                    value={shippingAddress}
                    onChange={(e) => setShippingAddress(e.target.value)}
                  />

                  <label htmlFor="checkout-coupon">COUPON CODE (OPTIONAL)</label>
                  <div style={{ display: "flex", gap: "8px", marginBottom: "10px" }}>
                    <input
                      id="checkout-coupon"
                      type="text"
                      placeholder="WELCOME20"
                      style={{ marginBottom: 0 }}
                      value={couponInput}
                      onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                    />
                    <button
                      type="button"
                      onClick={handleApplyCoupon}
                      disabled={couponBusy || !couponInput.trim() || cart.length === 0}
                      style={{
                        padding: "0 16px",
                        border: "1px solid rgba(30,27,22,0.3)",
                        background: "transparent",
                        fontSize: "11px",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {couponBusy ? "..." : "Apply"}
                    </button>
                  </div>

                  {couponError && (
                    <p style={{ color: "#9b2c2c", margin: "4px 0 10px", fontSize: "11px" }}>
                      {couponError}
                    </p>
                  )}

                  {appliedCoupon && (
                    <p style={{ color: "#3d6b47", margin: "4px 0 10px", fontSize: "11px" }}>
                      Coupon {appliedCoupon.code} applied: −€{appliedCoupon.discountAmount}
                    </p>
                  )}

                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      padding: "12px 0",
                      borderTop: "1px solid rgba(30,27,22,0.16)",
                      marginBottom: "14px",
                      fontSize: "13px",
                    }}
                  >
                    <span>Total Payable</span>
                    <strong>€{payableTotal}</strong>
                  </div>

                  {checkoutError && (
                    <p style={{ color: "#9b2c2c", margin: "0 0 12px", fontSize: "11px" }}>
                      {checkoutError}
                    </p>
                  )}

                  <button
                    className="checkout-button"
                    disabled={
                      checkoutBusy ||
                      cart.length === 0 ||
                      !/^\S+@\S+\.\S+$/.test(checkoutEmail)
                    }
                    onClick={handlePlaceOrder}
                  >
                    {checkoutBusy ? "Placing Order..." : "Complete Order"}
                  </button>
                  <span className="secure-note">
                    INVENTORY & PRICING VERIFIED SERVER-SIDE
                  </span>
                </>
              )}
            </div>
          </section>
        </div>
      )}
    </CartContext.Provider>
  );
}
