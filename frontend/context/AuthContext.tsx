"use client";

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
import type { PerfumeProduct } from "@/data/perfumes";
import { apiFetch } from "@/services/api";
import type { AuthUser } from "@/services/types";

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  wishlist: PerfumeProduct[];
  wishlistIds: Set<string>;
  refreshUser: () => Promise<void>;
  toggleWishlist: (productId: string) => Promise<void>;
  logoutCustomer: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  loading: true,
  wishlist: [],
  wishlistIds: new Set(),
  refreshUser: async () => {},
  toggleWishlist: async () => {},
  logoutCustomer: async () => {},
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [wishlist, setWishlist] = useState<PerfumeProduct[]>([]);
  const [loading, setLoading] = useState(true);

  const loadWishlist = useCallback(async () => {
    const res = await apiFetch<{ items?: PerfumeProduct[] }>("/api/account/wishlist");
    if (res.ok && Array.isArray(res.data.items)) {
      setWishlist(res.data.items);
    }
  }, []);

  const refreshUser = useCallback(async () => {
    try {
      const res = await apiFetch<{ authenticated: boolean; user: AuthUser | null }>("/api/auth/me");
      if (res.ok && res.data.authenticated && res.data.user) {
        setUser(res.data.user);
        await loadWishlist();
      } else {
        setUser(null);
        setWishlist([]);
      }
    } catch {
      setUser(null);
      setWishlist([]);
    } finally {
      setLoading(false);
    }
  }, [loadWishlist]);

  useEffect(() => {
    void refreshUser();
  }, [refreshUser]);

  const wishlistIds = useMemo(
    () => new Set(wishlist.map((p) => p.id)),
    [wishlist],
  );

  const toggleWishlist = useCallback(
    async (productId: string) => {
      if (!user) {
        router.push("/login");
        return;
      }
      const exists = wishlistIds.has(productId);
      const res = exists
        ? await apiFetch<{ items?: PerfumeProduct[] }>(`/api/account/wishlist/${productId}`, {
            method: "DELETE",
          })
        : await apiFetch<{ items?: PerfumeProduct[] }>("/api/account/wishlist", {
            method: "POST",
            body: JSON.stringify({ productId }),
          });
      if (res.ok && Array.isArray(res.data.items)) {
        setWishlist(res.data.items);
      }
    },
    [user, wishlistIds, router],
  );

  const logoutCustomer = useCallback(async () => {
    await apiFetch("/api/auth/logout", { method: "POST" });
    setUser(null);
    setWishlist([]);
  }, []);

  return (
    <AuthContext.Provider
      value={{ user, loading, wishlist, wishlistIds, refreshUser, toggleWishlist, logoutCustomer }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useCustomerAuth() {
  return useContext(AuthContext);
}
