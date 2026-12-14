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
import type { CustomerAddress, OrderRecord } from "@/services/types";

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

interface CheckoutFormState {
  customerName: string;
  customerPhone: string;
  alternatePhone: string;
  customerEmail: string;
  houseFlat: string;
  streetArea: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  deliveryInstructions: string;
}

interface QuoteSummary {
  items: Array<{
    productId: string;
    name: string;
    brand: string;
    size: number;
    quantity: number;
    unitPrice: number;
    lineTotal: number;
  }>;
  subtotal: number;
  discountAmount: number;
  appliedCode: string | null;
  shippingCharge: number;
  taxAmount: number;
  total: number;
}

type CheckoutStep = "shipping" | "review" | "payment";
type PaymentMethodOption = "card" | "apple_pay" | "paypal" | "bank_transfer";

const CART_STORAGE_KEY = "maison-ambre-cart-v3";
const LEGACY_CART_SESSION_KEY = "maison-ambre-cart-v2";
const RESUME_CHECKOUT_KEY = "maison-ambre-resume-checkout";
const CHECKOUT_DRAFT_KEY = "maison-ambre-checkout-draft-v1";

const COUNTRIES = [
  "India",
  "France",
  "United Kingdom",
  "United States",
  "United Arab Emirates",
  "Other",
];

const PAYMENT_OPTIONS: Array<{ id: PaymentMethodOption; label: string; caption: string }> = [
  { id: "card", label: "Credit / Debit Card", caption: "Visa, Mastercard, RuPay, Amex" },
  { id: "apple_pay", label: "Apple Pay / UPI Express", caption: "Encrypted express boutique pay" },
  { id: "paypal", label: "PayPal", caption: "Protected PayPal checkout" },
  { id: "bank_transfer", label: "Private Wire", caption: "Direct maison transfer" },
];

const EMPTY_FORM: CheckoutFormState = {
  customerName: "",
  customerPhone: "",
  alternatePhone: "",
  customerEmail: "",
  houseFlat: "",
  streetArea: "",
  city: "",
  state: "",
  postalCode: "",
  country: "India",
  deliveryInstructions: "",
};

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

function normalizePhone(raw: string, country: string): string {
  const digits = raw.replace(/\D/g, "");
  if (country.toLowerCase() === "india" && digits.length === 12 && digits.startsWith("91")) {
    return digits.slice(2);
  }
  if (country.toLowerCase() === "india" && digits.length === 11 && digits.startsWith("0")) {
    return digits.slice(1);
  }
  return digits;
}

function validateFormLocally(form: CheckoutFormState): Record<string, string> {
  const errs: Record<string, string> = {};
  const name = form.customerName.trim();
  const email = form.customerEmail.trim().toLowerCase();
  const country = form.country.trim();
  const phoneDigits = normalizePhone(form.customerPhone, country);
  const altDigits = form.alternatePhone.trim()
    ? normalizePhone(form.alternatePhone, country)
    : "";
  const houseFlat = form.houseFlat.trim();
  const streetArea = form.streetArea.trim();
  const city = form.city.trim();
  const state = form.state.trim();
  const postalCode = form.postalCode.trim();

  if (name.length < 2 || !/[A-Za-zÀ-ÿ]/.test(name)) {
    errs.customerName = "Full name is required (at least 2 letters).";
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    errs.customerEmail = "Enter a valid email address.";
  }
  if (!form.customerPhone.trim()) {
    errs.customerPhone = "Mobile number is required.";
  } else if (country.toLowerCase() === "india") {
    if (!/^[6-9]\d{9}$/.test(phoneDigits)) {
      errs.customerPhone = "Enter a valid 10-digit Indian mobile number starting with 6–9.";
    }
  } else if (!/^\d{7,15}$/.test(phoneDigits)) {
    errs.customerPhone = "Enter a valid mobile number (7–15 digits).";
  }

  if (form.alternatePhone.trim()) {
    if (country.toLowerCase() === "india" && !/^[6-9]\d{9}$/.test(altDigits)) {
      errs.alternatePhone = "Alternate phone must be a valid 10-digit mobile number.";
    } else if (country.toLowerCase() !== "india" && !/^\d{7,15}$/.test(altDigits)) {
      errs.alternatePhone = "Alternate phone must be 7–15 digits.";
    }
  }

  if (!houseFlat) {
    errs.houseFlat = "House / Flat number is required.";
  }
  if (streetArea.length < 3) {
    errs.streetArea = "Street / Area is required.";
  }
  if (city.length < 2 || /^\d+$/.test(city)) {
    errs.city = "Valid city name is required.";
  }
  if (state.length < 2 || /^\d+$/.test(state)) {
    errs.state = "Valid state is required.";
  }
  if (!country) {
    errs.country = "Country is required.";
  }
  if (!postalCode) {
    errs.postalCode = "PIN / ZIP code is required.";
  } else if (country.toLowerCase() === "india") {
    if (!/^[1-9]\d{5}$/.test(postalCode)) {
      errs.postalCode = "Enter a valid 6-digit Indian PIN code.";
    }
  } else if (!/^[A-Za-z0-9][A-Za-z0-9\s-]{1,8}[A-Za-z0-9]$/.test(postalCode)) {
    errs.postalCode = "Enter a valid postal / ZIP code.";
  }

  return errs;
}

function newIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `chk-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function CartProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [cart, setCart] = useState<CartLine[]>([]);
  const [cartHydrated, setCartHydrated] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [checkoutStep, setCheckoutStep] = useState<CheckoutStep>("shipping");
  const [authPromptOpen, setAuthPromptOpen] = useState(false);

  const [form, setForm] = useState<CheckoutFormState>(EMPTY_FORM);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saveAddressToAccount, setSaveAddressToAccount] = useState(true);
  const [savedAddresses, setSavedAddresses] = useState<CustomerAddress[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState<string>("");

  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodOption>("card");
  const [couponInput, setCouponInput] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState<{
    code: string;
    discountAmount: number;
  } | null>(null);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [couponBusy, setCouponBusy] = useState(false);
  const [reviewConfirmed, setReviewConfirmed] = useState(false);
  const [serverQuote, setServerQuote] = useState<QuoteSummary | null>(null);

  const [idempotencyKey, setIdempotencyKey] = useState<string>("");
  const [activeOrderId, setActiveOrderId] = useState<string | null>(null);
  const [activeIntentId, setActiveIntentId] = useState<string | null>(null);

  const [checkoutBusy, setCheckoutBusy] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [confirmedOrder, setConfirmedOrder] = useState<OrderRecord | null>(null);

  const { user: customerUser, loading: authLoading, refreshUser } = useCustomerAuth();
  const cartRef = useRef<CartLine[]>([]);
  const mergedForUserRef = useRef<string | null>(null);
  const inFlightPaymentRef = useRef(false);
  const draftRestoredRef = useRef(false);
  cartRef.current = cart;

  // Restore cart & checkout draft from localStorage cleanly on mount
  useEffect(() => {
    const restored = readStoredCart();
    setCart(restored);
    try {
      sessionStorage.removeItem(LEGACY_CART_SESSION_KEY);
      const rawDraft = localStorage.getItem(CHECKOUT_DRAFT_KEY);
      if (rawDraft) {
        const draft = JSON.parse(rawDraft) as {
          form?: Partial<CheckoutFormState>;
          step?: CheckoutStep;
          paymentMethod?: PaymentMethodOption;
          couponInput?: string;
          idempotencyKey?: string;
          checkoutOpen?: boolean;
        };
        if (draft?.form) {
          setForm((prev) => ({ ...prev, ...draft.form }));
        }
        if (draft?.paymentMethod) setPaymentMethod(draft.paymentMethod);
        if (draft?.couponInput) setCouponInput(draft.couponInput);
        if (draft?.idempotencyKey) setIdempotencyKey(draft.idempotencyKey);
        if (draft?.checkoutOpen && restored.length > 0) {
          // Only reopen cleanly if user is authenticated (handled in resume effect)
          localStorage.setItem(RESUME_CHECKOUT_KEY, "1");
        }
      }
    } catch {
      // ignore storage errors
    }
    draftRestoredRef.current = true;
    setCartHydrated(true);
  }, []);

  // Persist cart changes across reloads & redirects
  useEffect(() => {
    if (!cartHydrated) return;
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // Ignore storage errors
    }
  }, [cart, cartHydrated]);

  // Persist checkout form draft so refreshes mid-checkout never lose entered shipping info
  useEffect(() => {
    if (!draftRestoredRef.current) return;
    try {
      localStorage.setItem(
        CHECKOUT_DRAFT_KEY,
        JSON.stringify({
          form,
          step: checkoutStep,
          paymentMethod,
          couponInput,
          idempotencyKey,
          checkoutOpen,
        }),
      );
    } catch {
      // ignore
    }
  }, [form, checkoutStep, paymentMethod, couponInput, idempotencyKey, checkoutOpen]);

  // Sync profile, saved addresses & merge guest cart once signed in
  useEffect(() => {
    if (!cartHydrated) return;
    if (!customerUser) {
      mergedForUserRef.current = null;
      setSavedAddresses([]);
      return;
    }

    setForm((prev) => ({
      ...prev,
      customerName: prev.customerName || customerUser.name || "",
      customerEmail: customerUser.email,
      customerPhone: prev.customerPhone || customerUser.phone || "",
    }));

    if (mergedForUserRef.current === customerUser.id) return;
    mergedForUserRef.current = customerUser.id;

    const currentLines = cartRef.current.map((line) => ({
      productId: line.product.id,
      size: line.size,
      quantity: line.quantity,
    }));

    void (async () => {
      const [mergeRes, addrRes] = await Promise.all([
        apiFetch<{
          items?: Array<{ product: PerfumeProduct; size: number; quantity: number }>;
        }>("/api/account/cart/merge", {
          method: "POST",
          body: JSON.stringify({ items: currentLines }),
        }),
        apiFetch<{ addresses?: CustomerAddress[] }>("/api/account/addresses"),
      ]);

      if (mergeRes.ok && Array.isArray(mergeRes.data.items)) {
        setCart(
          mergeRes.data.items.map((item) => ({
            product: item.product,
            size: item.size,
            quantity: item.quantity,
          })),
        );
      }
      if (addrRes.ok && Array.isArray(addrRes.data.addresses)) {
        setSavedAddresses(addrRes.data.addresses);
      }
    })();
  }, [customerUser, cartHydrated]);

  const applySavedAddress = useCallback((addr: CustomerAddress) => {
    setSelectedAddressId(addr.id);
    setForm((prev) => ({
      ...prev,
      customerName: addr.fullName || prev.customerName,
      customerPhone: addr.phone || prev.customerPhone,
      houseFlat: addr.line2 ? addr.line1 : addr.line1.split(",")[0]?.trim() || addr.line1,
      streetArea: addr.line2 || addr.line1,
      city: addr.city || "",
      state: addr.state || "",
      postalCode: addr.postalCode || "",
      country: COUNTRIES.includes(addr.country) ? addr.country : "Other",
    }));
    setFieldErrors({});
  }, []);

  // Automatically resume checkout after login/register redirect or page reload while open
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

    if (shouldResume && cartRef.current.length > 0) {
      setAuthPromptOpen(false);
      setCartOpen(false);
      setCheckoutStep("shipping");
      setReviewConfirmed(false);
      setCheckoutError(null);
      setConfirmedOrder(null);
      if (!idempotencyKey) setIdempotencyKey(newIdempotencyKey());
      setCheckoutOpen(true);
    }
  }, [customerUser, authLoading, cartHydrated, pathname, idempotencyKey]);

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

  const resetCheckoutFlowState = useCallback(() => {
    setConfirmedOrder(null);
    setCheckoutError(null);
    setCouponError(null);
    setFieldErrors({});
    setReviewConfirmed(false);
    setServerQuote(null);
    setCheckoutStep("shipping");
    setActiveOrderId(null);
    setActiveIntentId(null);
    setIdempotencyKey(newIdempotencyKey());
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
    resetCheckoutFlowState();
    setCheckoutOpen(true);
  }, [customerUser, promptAuthForCheckout, resetCheckoutFlowState]);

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
      setServerQuote(null);
      setIdempotencyKey(newIdempotencyKey());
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
      resetCheckoutFlowState();
      setCheckoutOpen(true);
    },
    [addToCart, customerUser, promptAuthForCheckout, resetCheckoutFlowState],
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
      setServerQuote(null);
      setIdempotencyKey(newIdempotencyKey());
    },
    [syncServerCart],
  );

  const updateField = <K extends keyof CheckoutFormState>(key: K, value: CheckoutFormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
    setCheckoutError(null);
  };

  // Validate shipping + compute authoritative server quote before advancing to Step 2
  const runServerValidationAndQuote = async (overrideCouponCode?: string): Promise<boolean> => {
    if (!customerUser) {
      promptAuthForCheckout();
      return false;
    }

    const localErrs = validateFormLocally(form);
    if (Object.keys(localErrs).length > 0) {
      setFieldErrors(localErrs);
      setCheckoutError("Please correct the highlighted contact and shipping fields.");
      return false;
    }

    setCheckoutBusy(true);
    setCheckoutError(null);
    setFieldErrors({});
    try {
      const res = await apiFetch<{
        valid?: boolean;
        error?: string;
        details?: { fieldErrors?: Record<string, string> };
        summary?: QuoteSummary;
      }>("/api/orders/validate-checkout", {
        method: "POST",
        body: JSON.stringify({
          customerName: form.customerName.trim(),
          customerEmail: form.customerEmail.trim(),
          customerPhone: form.customerPhone.trim(),
          alternatePhone: form.alternatePhone.trim(),
          deliveryInstructions: form.deliveryInstructions.trim(),
          shippingDetails: {
            houseFlat: form.houseFlat.trim(),
            streetArea: form.streetArea.trim(),
            city: form.city.trim(),
            state: form.state.trim(),
            postalCode: form.postalCode.trim(),
            country: form.country.trim(),
          },
          couponCode: overrideCouponCode ?? appliedCoupon?.code ?? "",
          items: cart.map((line) => ({
            productId: line.product.id,
            size: line.size,
            quantity: line.quantity,
          })),
        }),
      });

      if (res.status === 401) {
        await refreshUser();
        promptAuthForCheckout();
        return false;
      }

      if (!res.ok || !res.data.summary) {
        if (res.data.details?.fieldErrors) {
          setFieldErrors(res.data.details.fieldErrors);
        }
        setCheckoutError(res.data.error ?? "Unable to validate shipping details.");
        return false;
      }

      setServerQuote(res.data.summary);

      // Save new address to account profile cleanly if requested
      if (saveAddressToAccount && !selectedAddressId) {
        void apiFetch<{ address?: CustomerAddress }>("/api/account/addresses", {
          method: "POST",
          body: JSON.stringify({
            label: "Delivery Address",
            fullName: form.customerName.trim(),
            line1: form.houseFlat.trim(),
            line2: form.streetArea.trim(),
            city: form.city.trim(),
            state: form.state.trim(),
            postalCode: form.postalCode.trim(),
            country: form.country.trim(),
            phone: normalizePhone(form.customerPhone, form.country),
            isDefault: savedAddresses.length === 0,
          }),
        }).then((savedRes) => {
          if (savedRes.ok && savedRes.data.address) {
            setSavedAddresses((prev) => [savedRes.data.address!, ...prev]);
            setSelectedAddressId(savedRes.data.address!.id);
          }
        });
      }

      return true;
    } catch {
      setCheckoutError("Network error while validating shipping details.");
      return false;
    } finally {
      setCheckoutBusy(false);
    }
  };

  const handleContinueToReview = async () => {
    const ok = await runServerValidationAndQuote();
    if (ok) {
      setReviewConfirmed(false);
      setCheckoutStep("review");
    }
  };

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
          customerEmail: form.customerEmail || customerUser?.email || "",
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
        await runServerValidationAndQuote(data.code);
      }
    } catch {
      setCouponError("Network error while validating coupon.");
    } finally {
      setCouponBusy(false);
    }
  };

  const handleProceedToPayment = () => {
    setCheckoutError(null);
    const localErrs = validateFormLocally(form);
    if (Object.keys(localErrs).length > 0 || !serverQuote) {
      setFieldErrors(localErrs);
      setCheckoutStep("shipping");
      setCheckoutError("Please complete valid shipping details before payment.");
      return;
    }
    if (!reviewConfirmed) {
      setCheckoutError("Please confirm your shipping and order details before payment.");
      return;
    }
    setCheckoutStep("payment");
  };

  const handlePayNow = async () => {
    if (inFlightPaymentRef.current || checkoutBusy) return;
    if (!customerUser) {
      promptAuthForCheckout();
      return;
    }
    const localErrs = validateFormLocally(form);
    if (Object.keys(localErrs).length > 0) {
      setFieldErrors(localErrs);
      setCheckoutStep("shipping");
      setCheckoutError("Mandatory contact and shipping details are required before payment.");
      return;
    }

    inFlightPaymentRef.current = true;
    setCheckoutBusy(true);
    setCheckoutError(null);

    const activeKey = idempotencyKey || newIdempotencyKey();
    if (!idempotencyKey) setIdempotencyKey(activeKey);

    try {
      // 1. Create or reuse pending order (strict backend validation & server pricing)
      const orderRes = await apiFetch<{
        error?: string;
        details?: { fieldErrors?: Record<string, string> };
        order?: OrderRecord;
      }>("/api/orders", {
        method: "POST",
        body: JSON.stringify({
          customerName: form.customerName.trim(),
          customerEmail: customerUser.email,
          customerPhone: form.customerPhone.trim(),
          alternatePhone: form.alternatePhone.trim(),
          deliveryInstructions: form.deliveryInstructions.trim(),
          shippingDetails: {
            houseFlat: form.houseFlat.trim(),
            streetArea: form.streetArea.trim(),
            city: form.city.trim(),
            state: form.state.trim(),
            postalCode: form.postalCode.trim(),
            country: form.country.trim(),
          },
          couponCode: appliedCoupon?.code ?? "",
          paymentMethod,
          deferPayment: true,
          idempotencyKey: activeKey,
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
        if (orderRes.data.details?.fieldErrors) {
          setFieldErrors(orderRes.data.details.fieldErrors);
          setCheckoutStep("shipping");
        }
        setCheckoutError(orderRes.data.error ?? "Unable to initialize order.");
        return;
      }

      const pendingOrder = orderRes.data.order;
      setActiveOrderId(pendingOrder.id);

      if (pendingOrder.paymentStatus === "paid") {
        setConfirmedOrder(pendingOrder);
        setCart([]);
        localStorage.removeItem(CHECKOUT_DRAFT_KEY);
        return;
      }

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

      const intentId = initRes.data.payment.paymentIntentId;
      setActiveIntentId(intentId);

      // 3. Server-side verification & payment confirmation
      const confirmRes = await apiFetch<{
        error?: string;
        order?: OrderRecord;
      }>("/api/payments/confirm", {
        method: "POST",
        body: JSON.stringify({
          orderId: pendingOrder.id,
          paymentIntentId: intentId,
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
      setActiveOrderId(null);
      setActiveIntentId(null);
      setIdempotencyKey("");
      try {
        localStorage.removeItem(RESUME_CHECKOUT_KEY);
        localStorage.removeItem(CHECKOUT_DRAFT_KEY);
      } catch {
        // ignore
      }
      router.refresh();
    } catch {
      setCheckoutError("Network error while completing payment.");
    } finally {
      inFlightPaymentRef.current = false;
      setCheckoutBusy(false);
    }
  };

  const handleCancelPayment = async () => {
    if (checkoutBusy) return;
    setCheckoutBusy(true);
    try {
      if (activeOrderId) {
        await apiFetch("/api/payments/cancel", {
          method: "POST",
          body: JSON.stringify({
            orderId: activeOrderId,
            paymentIntentId: activeIntentId || "",
          }),
        });
      }
      setActiveOrderId(null);
      setActiveIntentId(null);
      setIdempotencyKey(newIdempotencyKey());
      setCheckoutStep("review");
      setCheckoutError("Payment cancelled. Your items remain saved in your bag.");
    } finally {
      setCheckoutBusy(false);
    }
  };

  const displaySubtotal = serverQuote ? serverQuote.subtotal : cartTotal;
  const displayDiscount = serverQuote
    ? serverQuote.discountAmount
    : appliedCoupon?.discountAmount ?? 0;
  const displayShipping = serverQuote
    ? serverQuote.shippingCharge
    : displaySubtotal - displayDiscount >= 150 || cartTotal === 0
      ? 0
      : 12;
  const displayTotal = serverQuote
    ? serverQuote.total
    : Math.max(
        0,
        Math.round((displaySubtotal - displayDiscount + displayShipping) * 100) / 100,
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
                  <p>Shipping, taxes, and coupon codes calculated at checkout.</p>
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
                <div className="checkout-summary-card" style={{ display: "flex", justifyContent: "space-between" }}>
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
            if (e.target === e.currentTarget && !checkoutBusy) setCheckoutOpen(false);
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
              disabled={checkoutBusy}
              aria-label="Close dialog"
            >
              <X size={20} />
            </button>

            <div className="checkout-content">
              <div className="checkout-icon">
                <Check size={19} />
              </div>
              <p className="eyebrow">
                {confirmedOrder ? "ATELIER ORDER CONFIRMED" : "ATELIER CHECKOUT"}
              </p>
              <h2>
                {confirmedOrder
                  ? "Order Confirmed."
                  : checkoutStep === "shipping"
                    ? "Shipping Details."
                    : checkoutStep === "review"
                      ? "Order Review."
                      : "Payment."}
              </h2>

              {!confirmedOrder && (
                <div className="checkout-stepper" aria-label="Checkout progress">
                  <div
                    className={`checkout-step ${
                      checkoutStep === "shipping"
                        ? "checkout-step-active"
                        : "checkout-step-done"
                    }`}
                  >
                    1. Shipping
                  </div>
                  <div
                    className={`checkout-step ${
                      checkoutStep === "review"
                        ? "checkout-step-active"
                        : checkoutStep === "payment"
                          ? "checkout-step-done"
                          : ""
                    }`}
                  >
                    2. Review
                  </div>
                  <div
                    className={`checkout-step ${
                      checkoutStep === "payment" ? "checkout-step-active" : ""
                    }`}
                  >
                    3. Payment
                  </div>
                </div>
              )}

              {confirmedOrder ? (
                <>
                  <div className="checkout-summary-card">
                    <p style={{ margin: "0 0 8px", fontSize: "13px" }}>
                      Order <strong>{confirmedOrder.orderNumber}</strong> · Status:{" "}
                      <strong>{confirmedOrder.paymentStatus}</strong>
                    </p>
                    {confirmedOrder.transactionRef && (
                      <p style={{ margin: "0 0 8px", fontSize: "11px", color: "#685e50" }}>
                        Transaction Ref: {confirmedOrder.transactionRef}
                      </p>
                    )}
                    <p style={{ margin: "0 0 6px", fontSize: "11px", color: "#50473c" }}>
                      <strong>Recipient:</strong> {confirmedOrder.customerName} ({confirmedOrder.customerPhone})
                    </p>
                    <p style={{ margin: "0 0 10px", fontSize: "11px", color: "#50473c" }}>
                      <strong>Delivery Address:</strong> {confirmedOrder.shippingAddress}
                    </p>
                    {confirmedOrder.deliveryInstructions && (
                      <p style={{ margin: "0 0 10px", fontSize: "11px", color: "#6d6355" }}>
                        <strong>Notes:</strong> {confirmedOrder.deliveryInstructions}
                      </p>
                    )}
                    <div style={{ borderTop: "1px solid rgba(30,27,22,0.14)", paddingTop: "8px" }}>
                      {confirmedOrder.items.map((item) => (
                        <div
                          key={`${item.productId}-${item.size}`}
                          style={{ display: "flex", justifyContent: "space-between", padding: "3px 0" }}
                        >
                          <span>
                            {item.brand} {item.name} ({item.size}ml × {item.quantity})
                          </span>
                          <strong>€{item.lineTotal}</strong>
                        </div>
                      ))}
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          marginTop: "8px",
                          paddingTop: "8px",
                          borderTop: "1px solid rgba(30,27,22,0.14)",
                          fontSize: "13px",
                        }}
                      >
                        <span>Total Paid</span>
                        <strong>€{confirmedOrder.total}</strong>
                      </div>
                    </div>
                  </div>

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
                  {savedAddresses.length > 0 && (
                    <div className="checkout-address-picker">
                      <label htmlFor="saved-addr-select">SAVED SHIPPING ADDRESSES</label>
                      <select
                        id="saved-addr-select"
                        value={selectedAddressId}
                        onChange={(e) => {
                          const found = savedAddresses.find((a) => a.id === e.target.value);
                          if (found) applySavedAddress(found);
                          else setSelectedAddressId("");
                        }}
                      >
                        <option value="">Enter a new delivery address</option>
                        {savedAddresses.map((addr) => (
                          <option key={addr.id} value={addr.id}>
                            {addr.label}: {addr.line1}, {addr.city} {addr.postalCode} ({addr.country})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div className="checkout-grid">
                    <div>
                      <label htmlFor="checkout-name">FULL NAME *</label>
                      <input
                        id="checkout-name"
                        type="text"
                        placeholder="Aarav Mehta"
                        className={fieldErrors.customerName ? "checkout-input-invalid" : undefined}
                        aria-invalid={Boolean(fieldErrors.customerName)}
                        value={form.customerName}
                        onChange={(e) => updateField("customerName", e.target.value)}
                      />
                      {fieldErrors.customerName && (
                        <p className="checkout-field-error">{fieldErrors.customerName}</p>
                      )}
                    </div>

                    <div>
                      <label htmlFor="checkout-phone">MOBILE NUMBER *</label>
                      <input
                        id="checkout-phone"
                        type="tel"
                        placeholder={form.country === "India" ? "9876543210 (10 digits)" : "+33 6 12 34 56 78"}
                        className={fieldErrors.customerPhone ? "checkout-input-invalid" : undefined}
                        aria-invalid={Boolean(fieldErrors.customerPhone)}
                        value={form.customerPhone}
                        onChange={(e) => updateField("customerPhone", e.target.value)}
                      />
                      {fieldErrors.customerPhone && (
                        <p className="checkout-field-error">{fieldErrors.customerPhone}</p>
                      )}
                    </div>

                    <div>
                      <label htmlFor="checkout-email">EMAIL ADDRESS *</label>
                      <input
                        id="checkout-email"
                        type="email"
                        className={fieldErrors.customerEmail ? "checkout-input-invalid" : undefined}
                        aria-invalid={Boolean(fieldErrors.customerEmail)}
                        value={form.customerEmail}
                        onChange={(e) => updateField("customerEmail", e.target.value)}
                      />
                      {fieldErrors.customerEmail && (
                        <p className="checkout-field-error">{fieldErrors.customerEmail}</p>
                      )}
                    </div>

                    <div>
                      <label htmlFor="checkout-alt-phone">ALTERNATE PHONE (OPTIONAL)</label>
                      <input
                        id="checkout-alt-phone"
                        type="tel"
                        placeholder="Optional secondary number"
                        className={fieldErrors.alternatePhone ? "checkout-input-invalid" : undefined}
                        aria-invalid={Boolean(fieldErrors.alternatePhone)}
                        value={form.alternatePhone}
                        onChange={(e) => updateField("alternatePhone", e.target.value)}
                      />
                      {fieldErrors.alternatePhone && (
                        <p className="checkout-field-error">{fieldErrors.alternatePhone}</p>
                      )}
                    </div>

                    <div>
                      <label htmlFor="checkout-house">HOUSE / FLAT NUMBER *</label>
                      <input
                        id="checkout-house"
                        type="text"
                        placeholder="Flat 402, Heritage Residency"
                        className={fieldErrors.houseFlat ? "checkout-input-invalid" : undefined}
                        aria-invalid={Boolean(fieldErrors.houseFlat)}
                        value={form.houseFlat}
                        onChange={(e) => updateField("houseFlat", e.target.value)}
                      />
                      {fieldErrors.houseFlat && (
                        <p className="checkout-field-error">{fieldErrors.houseFlat}</p>
                      )}
                    </div>

                    <div>
                      <label htmlFor="checkout-street">STREET / AREA *</label>
                      <input
                        id="checkout-street"
                        type="text"
                        placeholder="MG Road, Indiranagar"
                        className={fieldErrors.streetArea ? "checkout-input-invalid" : undefined}
                        aria-invalid={Boolean(fieldErrors.streetArea)}
                        value={form.streetArea}
                        onChange={(e) => updateField("streetArea", e.target.value)}
                      />
                      {fieldErrors.streetArea && (
                        <p className="checkout-field-error">{fieldErrors.streetArea}</p>
                      )}
                    </div>

                    <div>
                      <label htmlFor="checkout-city">CITY *</label>
                      <input
                        id="checkout-city"
                        type="text"
                        placeholder="Bengaluru"
                        className={fieldErrors.city ? "checkout-input-invalid" : undefined}
                        aria-invalid={Boolean(fieldErrors.city)}
                        value={form.city}
                        onChange={(e) => updateField("city", e.target.value)}
                      />
                      {fieldErrors.city && (
                        <p className="checkout-field-error">{fieldErrors.city}</p>
                      )}
                    </div>

                    <div>
                      <label htmlFor="checkout-state">STATE *</label>
                      <input
                        id="checkout-state"
                        type="text"
                        placeholder="Karnataka"
                        className={fieldErrors.state ? "checkout-input-invalid" : undefined}
                        aria-invalid={Boolean(fieldErrors.state)}
                        value={form.state}
                        onChange={(e) => updateField("state", e.target.value)}
                      />
                      {fieldErrors.state && (
                        <p className="checkout-field-error">{fieldErrors.state}</p>
                      )}
                    </div>

                    <div>
                      <label htmlFor="checkout-pin">
                        {form.country === "India" ? "PIN CODE (6 DIGITS) *" : "POSTAL / ZIP CODE *"}
                      </label>
                      <input
                        id="checkout-pin"
                        type="text"
                        placeholder={form.country === "India" ? "560038" : "75001"}
                        className={fieldErrors.postalCode ? "checkout-input-invalid" : undefined}
                        aria-invalid={Boolean(fieldErrors.postalCode)}
                        value={form.postalCode}
                        onChange={(e) => updateField("postalCode", e.target.value)}
                      />
                      {fieldErrors.postalCode && (
                        <p className="checkout-field-error">{fieldErrors.postalCode}</p>
                      )}
                    </div>

                    <div>
                      <label htmlFor="checkout-country">COUNTRY *</label>
                      <select
                        id="checkout-country"
                        className={fieldErrors.country ? "checkout-input-invalid" : undefined}
                        value={form.country}
                        onChange={(e) => updateField("country", e.target.value)}
                      >
                        {COUNTRIES.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                      {fieldErrors.country && (
                        <p className="checkout-field-error">{fieldErrors.country}</p>
                      )}
                    </div>

                    <div className="checkout-field-full">
                      <label htmlFor="checkout-notes">DELIVERY INSTRUCTIONS (OPTIONAL)</label>
                      <textarea
                        id="checkout-notes"
                        placeholder="Call on arrival, security gate instructions, or gift wrap preference..."
                        value={form.deliveryInstructions}
                        onChange={(e) => updateField("deliveryInstructions", e.target.value)}
                      />
                    </div>
                  </div>

                  {!selectedAddressId && (
                    <label
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "8px",
                        marginBottom: "14px",
                        fontSize: "11px",
                        letterSpacing: "0.02em",
                        cursor: "pointer",
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={saveAddressToAccount}
                        onChange={(e) => setSaveAddressToAccount(e.target.checked)}
                        style={{ width: "16px", height: "16px" }}
                      />
                      <span>Save this shipping address to my account</span>
                    </label>
                  )}

                  {checkoutError && (
                    <p style={{ color: "#9b2c2c", margin: "0 0 12px", fontSize: "11px" }} role="alert">
                      {checkoutError}
                    </p>
                  )}

                  <button
                    type="button"
                    className="checkout-button"
                    disabled={checkoutBusy || cart.length === 0}
                    onClick={handleContinueToReview}
                  >
                    {checkoutBusy ? "Validating Details..." : "Review Order Summary"}
                  </button>
                  <span className="secure-note">
                    ALL FIELDS VALIDATED ON SERVER BEFORE PAYMENT
                  </span>
                </>
              ) : checkoutStep === "review" ? (
                <>
                  <div className="checkout-summary-card">
                    <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "8px" }}>
                      <strong>Shipping To</strong>
                      <button
                        type="button"
                        onClick={() => {
                          setCheckoutError(null);
                          setCheckoutStep("shipping");
                        }}
                        style={{
                          border: 0,
                          background: "transparent",
                          color: "#7a623d",
                          textDecoration: "underline",
                          fontSize: "11px",
                        }}
                      >
                        Edit Shipping
                      </button>
                    </div>
                    <p style={{ margin: "0 0 4px" }}>{form.customerName.trim()}</p>
                    <p style={{ margin: "0 0 4px", color: "#5c5347" }}>
                      {form.customerPhone.trim()} · {form.customerEmail.trim()}
                    </p>
                    <p style={{ margin: 0, color: "#4d453b" }}>
                      {form.houseFlat.trim()}, {form.streetArea.trim()}, {form.city.trim()},{" "}
                      {form.state.trim()} {form.postalCode.trim()}, {form.country.trim()}
                    </p>
                    {form.deliveryInstructions.trim() && (
                      <p style={{ margin: "6px 0 0", fontSize: "11px", color: "#6d6355" }}>
                        Instructions: {form.deliveryInstructions.trim()}
                      </p>
                    )}
                  </div>

                  <div className="checkout-summary-card">
                    {(serverQuote?.items ?? cart.map((line) => ({
                      productId: line.product.id,
                      name: line.product.name,
                      brand: line.product.brand,
                      size: line.size,
                      quantity: line.quantity,
                      unitPrice: getPerfumePriceForSize(line.product, line.size),
                      lineTotal: Math.round(getPerfumePriceForSize(line.product, line.size) * line.quantity * 100) / 100,
                    }))).map((item) => (
                      <div
                        key={`${item.productId}-${item.size}`}
                        style={{ display: "flex", justifyContent: "space-between", padding: "3px 0" }}
                      >
                        <span>
                          {item.brand} {item.name} ({item.size}ml × {item.quantity})
                        </span>
                        <strong>€{item.lineTotal}</strong>
                      </div>
                    ))}
                  </div>

                  <label htmlFor="checkout-coupon">COUPON CODE (OPTIONAL)</label>
                  <div style={{ display: "flex", gap: "8px", marginBottom: "10px" }}>
                    <input
                      id="checkout-coupon"
                      type="text"
                      placeholder="WELCOME20"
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
                      Coupon {appliedCoupon.code} applied: −€{displayDiscount}
                    </p>
                  )}

                  <div className="checkout-summary-card">
                    <div style={{ display: "flex", justifyContent: "space-between", padding: "3px 0" }}>
                      <span>Subtotal</span>
                      <span>€{displaySubtotal}</span>
                    </div>
                    {displayDiscount > 0 && (
                      <div style={{ display: "flex", justifyContent: "space-between", padding: "3px 0", color: "#3d6b47" }}>
                        <span>Discount</span>
                        <span>−€{displayDiscount}</span>
                      </div>
                    )}
                    <div style={{ display: "flex", justifyContent: "space-between", padding: "3px 0" }}>
                      <span>Boutique Courier</span>
                      <span>{displayShipping === 0 ? "Complimentary" : `€${displayShipping}`}</span>
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between", padding: "3px 0", color: "#6d6355" }}>
                      <span>Taxes</span>
                      <span>Included</span>
                    </div>
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        paddingTop: "8px",
                        marginTop: "6px",
                        borderTop: "1px solid rgba(30,27,22,0.16)",
                        fontSize: "14px",
                      }}
                    >
                      <span>Total Payable</span>
                      <strong>€{displayTotal}</strong>
                    </div>
                  </div>

                  <label
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "8px",
                      marginBottom: "14px",
                      fontSize: "11px",
                      letterSpacing: "0.02em",
                      cursor: "pointer",
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={reviewConfirmed}
                      onChange={(e) => {
                        setReviewConfirmed(e.target.checked);
                        setCheckoutError(null);
                      }}
                      style={{ width: "16px", height: "16px" }}
                    />
                    <span>I confirm my shipping details and order items are accurate.</span>
                  </label>

                  {checkoutError && (
                    <p style={{ color: "#9b2c2c", margin: "0 0 12px", fontSize: "11px" }} role="alert">
                      {checkoutError}
                    </p>
                  )}

                  <button
                    type="button"
                    className="checkout-button"
                    disabled={!reviewConfirmed || checkoutBusy || cart.length === 0}
                    onClick={handleProceedToPayment}
                  >
                    Proceed to Payment
                  </button>
                </>
              ) : (
                <>
                  <p>
                    Delivering to{" "}
                    <strong>
                      {form.houseFlat}, {form.streetArea}, {form.city} {form.postalCode}
                    </strong>{" "}
                    · {form.customerPhone}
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
                          disabled={checkoutBusy}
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
                    <span>Server-Verified Total</span>
                    <strong>€{displayTotal}</strong>
                  </div>

                  {checkoutError && (
                    <p style={{ color: "#9b2c2c", margin: "0 0 12px", fontSize: "11px" }} role="alert">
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
                      {checkoutBusy ? "Authorizing & Verifying..." : `Pay Now · €${displayTotal}`}
                    </button>
                    <button
                      type="button"
                      onClick={handleCancelPayment}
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
                      Cancel Payment & Return to Review
                    </button>
                  </div>
                  <span className="secure-note">
                    DUPLICATE-SUBMISSION LOCK & SERVER PAYMENT VERIFICATION ACTIVE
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
