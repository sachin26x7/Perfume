import type { Metadata } from "next";
import { SprayProvider } from "@/components/spray/SprayProvider";
import { CartProvider } from "@/components/store/CartProvider";
import { AuthProvider } from "@/context/AuthContext";
import "./globals.css";

export const metadata: Metadata = {
  title: "Maison Ambre — 3D Luxury Fragrance Showroom",
  description:
    "Explore an interactive 3D luxury perfume showroom. Inspect authentic sculpted flacons in 360° and experience real-time atomized fragrance mist.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>
        <AuthProvider>
          <SprayProvider>
            <CartProvider>{children}</CartProvider>
          </SprayProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
