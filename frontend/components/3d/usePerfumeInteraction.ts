"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useViewportSpray } from "@/components/spray/SprayProvider";

export type PerfumeInteractionState =
  | "IDLE"
  | "OPENING_CAP"
  | "READY_TO_SPRAY"
  | "SPRAYING";

const CAP_OPEN_DURATION_MS = 700;
const SPRAY_CYCLE_DURATION_MS = 460;

interface InteractionStore {
  key: string;
  state: PerfumeInteractionState;
  sprayKey: number;
}

export interface InteractionCapabilities {
  supportsCapAnimation?: boolean;
  supportsSprayAnimation?: boolean;
}

export function usePerfumeInteraction(
  resetKey: string,
  capabilities?: InteractionCapabilities,
) {
  const { clearViewportSpray } = useViewportSpray();
  const [store, setStore] = useState<InteractionStore>({
    key: resetKey,
    state: "IDLE",
    sprayKey: 0,
  });

  const supportsCap = capabilities?.supportsCapAnimation ?? true;
  const supportsSpray = capabilities?.supportsSprayAnimation ?? true;

  const activeKeyRef = useRef<string>(resetKey);
  const stateRef = useRef<PerfumeInteractionState>("IDLE");
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const currentStore: InteractionStore =
    store.key === resetKey
      ? store
      : { key: resetKey, state: "IDLE", sprayKey: 0 };

  if (activeKeyRef.current !== resetKey) {
    activeKeyRef.current = resetKey;
    stateRef.current = "IDLE";
  }

  useEffect(() => {
    clearTimer();
    activeKeyRef.current = resetKey;
    stateRef.current = "IDLE";
    clearViewportSpray();
    setStore({ key: resetKey, state: "IDLE", sprayKey: 0 });
    return clearTimer;
  }, [resetKey, clearTimer, clearViewportSpray]);

  const triggerSprayCycle = useCallback(
    (scheduledKey: string) => {
      if (!supportsSpray) return;
      clearTimer();
      stateRef.current = "SPRAYING";
      setStore((prev) => ({
        key: scheduledKey,
        state: "SPRAYING",
        sprayKey: (prev.key === scheduledKey ? prev.sprayKey : 0) + 1,
      }));

      timerRef.current = setTimeout(() => {
        if (activeKeyRef.current !== scheduledKey) return;
        stateRef.current = "READY_TO_SPRAY";
        setStore((prev) => ({
          key: scheduledKey,
          state: "READY_TO_SPRAY",
          sprayKey: prev.key === scheduledKey ? prev.sprayKey : 0,
        }));
        timerRef.current = null;
      }, SPRAY_CYCLE_DURATION_MS);
    },
    [clearTimer, supportsSpray],
  );

  const handleBottleInteract = useCallback(() => {
    if (!supportsCap && !supportsSpray) return;

    const scheduledKey = activeKeyRef.current;
    const current = stateRef.current;

    if (current === "IDLE") {
      if (!supportsCap) {
        triggerSprayCycle(scheduledKey);
        return;
      }

      clearTimer();
      stateRef.current = "OPENING_CAP";
      setStore((prev) => ({
        key: scheduledKey,
        state: "OPENING_CAP",
        sprayKey: prev.key === scheduledKey ? prev.sprayKey : 0,
      }));

      timerRef.current = setTimeout(() => {
        if (activeKeyRef.current !== scheduledKey) return;
        stateRef.current = "READY_TO_SPRAY";
        setStore((prev) => ({
          key: scheduledKey,
          state: "READY_TO_SPRAY",
          sprayKey: prev.key === scheduledKey ? prev.sprayKey : 0,
        }));
        timerRef.current = null;
      }, CAP_OPEN_DURATION_MS);
      return;
    }

    if (current === "OPENING_CAP" || current === "SPRAYING") {
      return;
    }

    if (current === "READY_TO_SPRAY") {
      triggerSprayCycle(scheduledKey);
    }
  }, [clearTimer, supportsCap, supportsSpray, triggerSprayCycle]);

  const resetInteraction = useCallback(() => {
    clearTimer();
    stateRef.current = "IDLE";
    clearViewportSpray();
    setStore({ key: activeKeyRef.current, state: "IDLE", sprayKey: 0 });
  }, [clearTimer, clearViewportSpray]);

  return {
    interactionState: currentStore.state,
    sprayKey: currentStore.sprayKey,
    capOpen:
      supportsCap &&
      (currentStore.state === "OPENING_CAP" ||
        currentStore.state === "READY_TO_SPRAY" ||
        currentStore.state === "SPRAYING"),
    isSwinging: currentStore.state === "IDLE",
    handleBottleInteract,
    resetInteraction,
  };
}
