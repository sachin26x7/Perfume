"use client";

import { useEffect, type RefObject } from "react";
import { disposeCatalogRenderer } from "./catalogRenderer";

interface Catalog3DCanvasProps {
  eventSource?: RefObject<HTMLElement | null>;
}

export function Catalog3DCanvas(_props: Catalog3DCanvasProps) {
  useEffect(() => {
    return () => {
      disposeCatalogRenderer();
    };
  }, []);

  return null;
}
