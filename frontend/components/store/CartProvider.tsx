"use client";

import { Check, Lock, Minus, Plus, ShoppingBag, X } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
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

const CART_STORAGE_KEY = "maison-ambre-cart-v3";
const LEGACY_CART_SESSION_KEY = "maison-ambre-cart-v2";
const RESUME_CHECKOUT_KEY = "maison-ambre-resume-checkout";

type PaymentMethodOption = "card" | "apple_pay" | "paypal" | "bank_transfer";

const PAYMENT_OPTIONS: Array<{ id: PaymentMethodOption; label: string; caption: string }> = [
  { id: "card", label: "Credit / Debit Card", caption: "Visa, Mastercard, Amex" },
  { id: "apple_pay", label: "Apple Pay", caption: "Encrypted express boutique pay" },
  { id: "paypal", label: "PayPal", caption: "Protected PayPal checkout" },
  { id: "bank_transfer", label: "Private Wire", caption: "Direct maison transfer" },
];

const CartContext = createContext<CartContextValue | null>(null);

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) {
    throw new Error("useCart must be used within CartProvider");
  }
  return ctx;
}

function readStoredCart(): CartLine[] {
  if (typeof window === "undefined") return [];
  try {
    const raw =
      localStorage.getItem(CART_STORAGE_KEY) ||
      sessionStorage.getItem(LEGACY_CART_SESSION_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as CartLine[];
    return Array.isArray(parsed)
      ? parsed.filter((line) => line?.product?.id && Number(line.quantity) > 0)
      : [];
  } catch {
    return [];
  }
}

export function CartProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [cart, setCart] = useState<CartLine[]>([]);
  const [cartHydrated, setCartHydrated] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [checkoutStep, setCheckoutStep] = useState<"shipping" | "payment">("shipping");
  const [authPromptOpen, setAuthPromptOpen] = useState(false);

  const [customerName, setCustomerName] = useState("");
  const [checkoutEmail, setCheckoutEmail] = useState("");
  const [shippingAddress, setShippingAddress] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodOption>("card");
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
    paymentStatus?: string;
  } | null>(null);

  const { user: customerUser, loading: authLoading, refreshUser } = useCustomerAuth();
  const cartRef = useRef<CartLine[]>([]);
  const mergedForUserRef = useRef<string | null>(null);
  cartRef.current = cart;

  // Load persisted cart from localStorage cleanly on mount
  useEffect(() => {
    const restored = readStoredCart();
    setCart(restored);
    setCartHydrated(true);
    try {
      sessionStorage.removeItem(LEGACY_CART_SESSION_KEY);
    } catch {
      // ignore
    }
  }, []);

  // Persist cart changes across reloads, auth redirects, and tabs
  useEffect(() => {
    if (!cartHydrated) return;
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // Ignore storage access errors
    }
  }, [cart, cartHydrated]);

  // Sync profile fields & merge guest cart into authenticated backend cart once signed in
  useEffect(() => {
    if (!cartHydrated) return;
    if (!customerUser) {
      mergedForUserRef.current = null;
      return;
    }

    setCheckoutEmail(customerUser.email);
    setCustomerName((prev) => prev || customerUser.name);

    if (mergedForUserRef.current === customerUser.id) return;
    mergedForUserRef.current = customerUser.id;

    const currentLines = cartRef.current.map((line) => ({
      productId: line.product.id,
      size: line.size,
      quantity: line.quantity,
    }));

    void (async () => {
      const res = await apiFetch<{
        items?: Array<{ product: PerfumeProduct; size: number; quantity: number }>;
      }>("/api/account/cart/merge", {
        method: "POST",
        body: JSON.stringify({ items: currentLines }),
      });

      if (res.ok && Array.isArray(res.data.items)) {
        setCart(
          res.data.items.map((item) => ({
            product: item.product,
            size: item.size,
            quantity: item.quantity,
          })),
        );
      }
    })();
  }, [customerUser, cartHydrated]);

  // Automatically resume checkout modal after login/registration redirect (?checkout=1)
  useEffect(() => {
    if (!cartHydrated || authLoading || !customerUser) return;
    let shouldResume = false;
    try {
      const params = new URLSearchParams(window.location.search);
      const fromUrl = params.get("checkout") === "1";
      const fromStorage = localStorage.getItem(RESUME_CHECKOUT_KEY) === "1";
      shouldResume = fromUrl || fromStorage;
      if (shouldResume) {
        localStorage.removeItem(RESUME_CHECKOUT_KEY);
        if (fromUrl) {
          params.delete("checkout");
          const qs = params.toString();
          const cleanUrl = `${window.location.pathname}${qs ? `?${qs}` : ""}${window.location.hash}`;
          window.history.replaceState({}, "", cleanUrl);
        }
      }
    } catch {
      shouldResume = false;
    }

    if (shouldResume) {
      setAuthPromptOpen(false);
      setCartOpen(false);
      setCheckoutStep("shipping");
      setCheckoutError(null);
      setConfirmedOrder(null);
      setCheckoutOpen(true);
    }
  }, [customerUser, authLoading, cartHydrated, pathname]);

  const syncServerCart = useCallback(
    (nextCart: CartLine[]) => {
      if (!customerUser) return;
      void apiFetch("/api/account/cart", {
        method: "PUT",
        body: JSON.stringify({
          items: nextCart.map((line) => ({
            productId: line.product.id,
            size: line.size,
            quantity: line.quantity,
          })),
        }),
      });
    },
    [customerUser],
  );

  const cartCount = useMemo(
    () => cart.reduce((total, line) => total + line.quantity, 0),
    [cart],
  );

  const cartTotal = useMemo(
    () =>
      Math.round(
        cart.reduce(
          (total, line) =>
            total + getPerfumePriceForSize(line.product, line.size) * line.quantity,
          0,
        ) * 100,
      ) / 100,
    [cart],
  );

  const resetCheckoutState = useCallback(() => {
    setConfirmedOrder(null);
    setCheckoutError(null);
    setCouponError(null);
    setCheckoutStep("shipping");
  }, []);

  const promptAuthForCheckout = useCallback(() => {
    try {
      localStorage.setItem(RESUME_CHECKOUT_KEY, "1");
    } catch {
      // ignore
    }
    setCartOpen(false);
    setCheckoutOpen(false);
    setAuthPromptOpen(true);
  }, []);

  const openAuthenticatedCheckout = useCallback(() => {
    if (!customerUser) {
      promptAuthForCheckout();
      return;
    }
    setCartOpen(false);
    resetCheckoutState();
    setCheckoutOpen(true);
  }, [customerUser, promptAuthForCheckout, resetCheckoutState]);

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
        const next = existing
          ? current.map((line) =>
              line.product.id === product.id && line.size === size
                ? { ...line, quantity: Math.min(product.stock, line.quantity + amount) }
                : line,
            )
          : [...current, { product, quantity: Math.min(product.stock, amount), size }];
        syncServerCart(next);
        return next;
      });
      setAppliedCoupon(null);
      if (openDrawer) setCartOpen(true);
    },
    [syncServerCart],
  );

  const startBuyNow = useCallback(
    (product: PerfumeProduct, amount = 1, size = product.defaultSize) => {
      if (product.stock <= 0) return;
      addToCart(product, amount, size, false);
      if (!customerUser) {
        promptAuthForCheckout();
        return;
      }
      resetCheckoutState();
      setCheckoutOpen(true);
    },
    [addToCart, customerUser, promptAuthForCheckout, resetCheckoutState],
  );

  const changeQuantity = useCallback(
    (id: string, size: number, delta: number) => {
      setCart((current) => {
        const next = current
          .map((line) =>
            line.product.id === id && line.size === size
              ? {
                  ...line,
                  quantity: Math.min(line.product.stock, line.quantity + delta),
                }
              : line,
          )
          .filter((line) => line.quantity > 0);
        syncServerCart(next);
        return next;
      });
      setAppliedCoupon(null);
    },
    [syncServerCart],
  );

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

  const handleContinueToPayment = () => {
    setCheckoutError(null);
    if (!customerUser) {
      promptAuthForCheckout();
      return;
    }
    if (customerName.trim().length < 2) {
      setCheckoutError("Please enter your full name.");
      return;
    }
    if (shippingAddress.trim().length < 6) {
      setCheckoutError("Please enter your complete shipping address.");
      return;
    }
    setCheckoutStep("payment");
  };

  const handlePayNow = async () => {
    if (!customerUser) {
      promptAuthForCheckout();
      return;
    }

    setCheckoutBusy(true);
    setCheckoutError(null);
    try {
      // 1. Create order on backend (requires verified customer session, recalculates totals)
      const orderRes = await apiFetch<{
        error?: string;
        order?: { id: string; orderNumber: string; total: number; discountAmount: number };
      }>("/api/orders", {
        method: "POST",
        body: JSON.stringify({
          customerName: customerName.trim(),
          customerEmail: customerUser.email,
          shippingAddress: shippingAddress.trim(),
          couponCode: appliedCoupon?.code ?? "",
          paymentMethod,
          deferPayment: true,
          items: cart.map((line) => ({
            productId: line.product.id,
            size: line.size,
            quantity: line.quantity,
          })),
        }),
      });

      if (orderRes.status === 401) {
        await refreshUser();
        promptAuthForCheckout();
        return;
      }

      if (!orderRes.ok || !orderRes.data.order) {
        setCheckoutError(orderRes.data.error ?? "Unable to initialize order.");
        return;
      }

      const pendingOrder = orderRes.data.order;

      // 2. Initiate server payment intent
      const initRes = await apiFetch<{
        error?: string;
        payment?: { paymentIntentId: string };
      }>("/api/payments/initiate", {
        method: "POST",
        body: JSON.stringify({
          orderId: pendingOrder.id,
          paymentMethod,
        }),
      });

      if (initRes.status === 401) {
        await refreshUser();
        promptAuthForCheckout();
        return;
      }

      if (!initRes.ok || !initRes.data.payment?.paymentIntentId) {
        setCheckoutError(initRes.data.error ?? "Unable to initiate payment session.");
        return;
      }

      // 3. Confirm & verify payment server-side
      const confirmRes = await apiFetch<{
        error?: string;
        order?: {
          orderNumber: string;
          total: number;
          discountAmount: number;
          paymentStatus: string;
        };
      }>("/api/payments/confirm", {
        method: "POST",
        body: JSON.stringify({
          orderId: pendingOrder.id,
          paymentIntentId: initRes.data.payment.paymentIntentId,
        }),
      });

      if (confirmRes.status === 401) {
        await refreshUser();
        promptAuthForCheckout();
        return;
      }

      if (!confirmRes.ok || !confirmRes.data.order || confirmRes.data.order.paymentStatus !== "paid") {
        setCheckoutError(confirmRes.data.error ?? "Payment was not completed.");
        return;
      }

      setConfirmedOrder(confirmRes.data.order);
      setCart([]);
      setAppliedCoupon(null);
      setCouponInput("");
      try {
        localStorage.removeItem(RESUME_CHECKOUT_KEY);
      } catch {
        // ignore
      }
      router.refresh();
    } catch {
      setCheckoutError("Network error while completing payment.");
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
                        <strong>€{Math.round(unitPrice * lineQty * 100) / 100}</strong>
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
                    onClick={openAuthenticatedCheckout}
                  >
                    Proceed to Checkout
                  </button>
                  <span className="secure-note">
                    {customerUser
                      ? `SIGNED IN AS ${customerUser.email.toUpperCase()}`
                      : "ACCOUNT SIGN-IN REQUIRED AT CHECKOUT"}
                  </span>
                </div>
              </>
            )}
          </aside>
        </div>
      )}

      {authPromptOpen && (
        <div
          className="overlay modal-overlay"
          onPointerDown={(e) => {
            if (e.target === e.currentTarget) setAuthPromptOpen(false);
          }}
        >
          <section
            className="product-modal checkout-modal"
            onPointerDown={(e) => e.stopPropagation()}
            aria-labelledby="auth-gate-title"
          >
            <button
              type="button"
              className="icon-button modal-close"
              onClick={() => setAuthPromptOpen(false)}
              aria-label="Close dialog"
            >
              <X size={20} />
            </button>
            <div className="checkout-content">
              <div className="checkout-icon">
                <Lock size={17} />
              </div>
              <p className="eyebrow">PRIVATE CLIENT CHECKOUT</p>
              <h2 id="auth-gate-title">Sign In to Continue.</h2>
              <p style={{ fontSize: "12px", lineHeight: 1.7, color: "#4e463b" }}>
                Please login or create an account to continue with your purchase.
              </p>

              {cartCount > 0 && (
                <div
                  style={{
                    padding: "12px 14px",
                    marginBottom: "18px",
                    border: "1px solid rgba(30,27,22,0.16)",
                    display: "flex",
                    justifyContent: "space-between",
                    fontSize: "12px",
                  }}
                >
                  <span>
                    Saved bag ({cartCount} {cartCount === 1 ? "item" : "items"})
                  </span>
                  <strong>€{cartTotal}</strong>
                </div>
              )}

              <div style={{ display: "grid", gap: "10px" }}>
                <button
                  type="button"
                  className="checkout-button"
                  onClick={() => {
                    setAuthPromptOpen(false);
                    router.push("/login?next=checkout");
                  }}
                >
                  Login
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthPromptOpen(false);
                    router.push("/register?next=checkout");
                  }}
                  style={{
                    width: "100%",
                    height: "46px",
                    borderRadius: "999px",
                    border: "1px solid rgba(30,27,22,0.34)",
                    background: "transparent",
                    color: "#1e1b16",
                    fontSize: "11px",
                    letterSpacing: "0.08em",
                  }}
                >
                  Create Account
                </button>
              </div>
              <span className="secure-note">YOUR SELECTION REMAINS SAVED IN YOUR BAG</span>
            </div>
          </section>
        </div>
      )}

      {checkoutOpen && customerUser && (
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
              <p className="eyebrow">
                {confirmedOrder
                  ? "ORDER COMPLETE"
                  : checkoutStep === "shipping"
                    ? "STEP 1 OF 2 · SHIPPING & SUMMARY"
                    : "STEP 2 OF 2 · PAYMENT"}
              </p>
              <h2>
                {confirmedOrder
                  ? "Order Confirmed."
                  : checkoutStep === "shipping"
                    ? "Checkout, thoughtfully."
                    : "Complete Payment."}
              </h2>

              {confirmedOrder ? (
                <>
                  <p>
                    Thank you. Order <strong>{confirmedOrder.orderNumber}</strong> is verified{" "}
                    <strong>({confirmedOrder.paymentStatus ?? "paid"})</strong> for €
                    {confirmedOrder.total}
                    {confirmedOrder.discountAmount > 0
                      ? ` (saved €${confirmedOrder.discountAmount})`
                      : ""}
                    .
                  </p>
                  <div style={{ display: "grid", gap: "10px" }}>
                    <button
                      type="button"
                      className="checkout-button"
                      onClick={() => {
                        setCheckoutOpen(false);
                        router.push("/account/orders");
                      }}
                    >
                      View Order History
                    </button>
                    <button
                      type="button"
                      onClick={() => setCheckoutOpen(false)}
                      style={{
                        width: "100%",
                        height: "44px",
                        borderRadius: "999px",
                        border: "1px solid rgba(30,27,22,0.28)",
                        background: "transparent",
                        color: "#1e1b16",
                        fontSize: "11px",
                        letterSpacing: "0.08em",
                      }}
                    >
                      Return to Showroom
                    </button>
                  </div>
                </>
              ) : checkoutStep === "shipping" ? (
                <>
                  <div
                    style={{
                      textAlign: "left",
                      padding: "10px 12px",
                      marginBottom: "14px",
                      border: "1px solid rgba(30,27,22,0.14)",
                      fontSize: "11px",
                      maxHeight: "120px",
                      overflowY: "auto",
                    }}
                  >
                    {cart.map((line) => (
                      <div
                        key={`${line.product.id}-${line.size}`}
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          padding: "3px 0",
                        }}
                      >
                        <span>
                          {line.product.brand} {line.product.name} ({line.size}ml × {line.quantity})
                        </span>
                        <strong>
                          €
                          {Math.round(
                            getPerfumePriceForSize(line.product, line.size) * line.quantity * 100,
                          ) / 100}
                        </strong>
                      </div>
                    ))}
                  </div>

                  <label htmlFor="checkout-name">FULL NAME</label>
                  <input
                    id="checkout-name"
                    type="text"
                    placeholder="Camille Laurent"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                  />

                  <label htmlFor="checkout-email">ACCOUNT EMAIL</label>
                  <input
                    id="checkout-email"
                    type="email"
                    value={customerUser.email}
                    readOnly
                    style={{ opacity: 0.78, cursor: "default" }}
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
                    type="button"
                    className="checkout-button"
                    disabled={cart.length === 0}
                    onClick={handleContinueToPayment}
                  >
                    Continue to Payment
                  </button>
                  <span className="secure-note">INVENTORY & PRICING VERIFIED SERVER-SIDE</span>
                </>
              ) : (
                <>
                  <p>
                    Delivering to <strong>{shippingAddress}</strong>
                  </p>

                  <div
                    role="radiogroup"
                    aria-label="Payment method"
                    style={{ display: "grid", gap: "8px", marginBottom: "16px", textAlign: "left" }}
                  >
                    {PAYMENT_OPTIONS.map((opt) => {
                      const active = paymentMethod === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          onClick={() => setPaymentMethod(opt.id)}
                          style={{
                            padding: "12px 14px",
                            border: active
                              ? "1px solid #8c754f"
                              : "1px solid rgba(30,27,22,0.2)",
                            background: active ? "rgba(140,117,79,0.1)" : "transparent",
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                            fontSize: "12px",
                            color: "#1e1b16",
                          }}
                        >
                          <span>
                            <strong style={{ display: "block", fontWeight: 500 }}>
                              {opt.label}
                            </strong>
                            <span style={{ fontSize: "10px", color: "#6d6457" }}>
                              {opt.caption}
                            </span>
                          </span>
                          <span>{active ? "Selected" : ""}</span>
                        </button>
                      );
                    })}
                  </div>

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
                    <span>Authorized Total</span>
                    <strong>€{payableTotal}</strong>
                  </div>

                  {checkoutError && (
                    <p style={{ color: "#9b2c2c", margin: "0 0 12px", fontSize: "11px" }}>
                      {checkoutError}
                    </p>
                  )}

                  <div style={{ display: "grid", gap: "10px" }}>
                    <button
                      type="button"
                      className="checkout-button"
                      disabled={checkoutBusy || cart.length === 0}
                      onClick={handlePayNow}
                    >
                      {checkoutBusy ? "Processing Payment..." : `Pay Now · €${payableTotal}`}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setCheckoutError(null);
                        setCheckoutStep("shipping");
                      }}
                      disabled={checkoutBusy}
                      style={{
                        width: "100%",
                        height: "42px",
                        borderRadius: "999px",
                        border: "1px solid rgba(30,27,22,0.24)",
                        background: "transparent",
                        color: "#4a4338",
                        fontSize: "11px",
                      }}
                    >
                      Back to Shipping
                    </button>
                  </div>
                  <span className="secure-note">
                    AUTHENTICATED SESSION & SERVER PAYMENT VERIFICATION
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
