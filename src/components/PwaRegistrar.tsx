"use client";

import { useEffect, useRef } from "react";
import { toast } from "sonner";

const UPDATE_CHECK_INTERVAL_MS = 5 * 60 * 1000; // 5 minutes
const FORM_GUARD_PREFIXES = ["/register", "/admin/walkin", "/profile/edit"];

function isProtectedFormRoute(): boolean {
  if (typeof window === "undefined") return false;
  const pathname = window.location.pathname || "";
  return FORM_GUARD_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

async function fetchLiveVersion(): Promise<string | null> {
  try {
    const res = await fetch(`/version.json?_t=${Date.now()}`, {
      cache: "no-store",
      headers: { "Cache-Control": "no-cache" },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { version?: string };
    return typeof data.version === "string" && data.version.trim()
      ? data.version.trim()
      : null;
  } catch {
    return null;
  }
}

export default function PwaRegistrar() {
  const initialVersionRef = useRef<string | null>(null);
  const reloadingRef = useRef(false);
  const promptShownRef = useRef(false);

  useEffect(() => {
    if (typeof window === "undefined") return;

    let registrationRef: ServiceWorkerRegistration | null = null;
    let intervalId: ReturnType<typeof setInterval> | null = null;

    const triggerReloadOnce = () => {
      if (reloadingRef.current) return;
      reloadingRef.current = true;
      window.location.reload();
    };

    const applyUpdateNow = (reg: ServiceWorkerRegistration | null) => {
      if (reg?.waiting) {
        reg.waiting.postMessage({ type: "SKIP_WAITING" });
        // Fallback reload in case controllerchange does not fire promptly
        setTimeout(triggerReloadOnce, 1200);
      } else {
        triggerReloadOnce();
      }
    };

    const handleNewVersionDetected = (reg: ServiceWorkerRegistration | null) => {
      if (reloadingRef.current) return;

      if (isProtectedFormRoute()) {
        if (promptShownRef.current) return;
        promptShownRef.current = true;
        toast.info("🚀 มีอัปเดตระบบเวอร์ชันใหม่!", {
          id: "pwa-update-prompt",
          description: "บันทึกข้อมูลที่กำลังกรอกให้เรียบร้อย แล้วกดปุ่มเพื่ออัปเดต",
          action: {
            label: "อัปเดตเลย",
            onClick: () => applyUpdateNow(reg),
          },
          duration: Infinity,
        });
        return;
      }

      toast.info("🔄 พบเวอร์ชันใหม่ กำลังอัปเดตระบบอัตโนมัติ...", {
        id: "pwa-auto-updating",
        duration: 2500,
      });
      setTimeout(() => applyUpdateNow(reg), 650);
    };

    const checkForUpdates = async () => {
      if (!navigator.onLine || reloadingRef.current) return;

      // 1. Trigger Service Worker update check
      if (registrationRef) {
        try {
          await registrationRef.update();
          if (registrationRef.waiting) {
            handleNewVersionDetected(registrationRef);
            return;
          }
        } catch {
          // Ignore transient network errors during SW update check
        }
      }

      // 2. Compare /version.json (reliable on iOS Safari PWA as well)
      const latestVersion = await fetchLiveVersion();
      if (!latestVersion) return;

      if (!initialVersionRef.current) {
        initialVersionRef.current = latestVersion;
        return;
      }

      if (latestVersion !== initialVersionRef.current) {
        handleNewVersionDetected(registrationRef);
      }
    };

    const onControllerChange = () => {
      if (!isProtectedFormRoute()) {
        triggerReloadOnce();
      }
    };

    const handleRegistration = async () => {
      // Seed initial version baseline
      initialVersionRef.current = await fetchLiveVersion();

      if (!("serviceWorker" in navigator)) return;

      navigator.serviceWorker.addEventListener(
        "controllerchange",
        onControllerChange
      );

      try {
        const registration = await navigator.serviceWorker.register("/sw.js", {
          updateViaCache: "none",
        });
        registrationRef = registration;

        if (registration.waiting) {
          handleNewVersionDetected(registration);
        }

        registration.onupdatefound = () => {
          const installingWorker = registration.installing;
          if (!installingWorker) return;

          installingWorker.onstatechange = () => {
            if (
              installingWorker.state === "installed" &&
              navigator.serviceWorker.controller
            ) {
              handleNewVersionDetected(registration);
            }
          };
        };
      } catch (err) {
        console.error("[PWA] Service Worker registration failed:", err);
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        void checkForUpdates();
      }
    };

    const handleOnline = () => {
      void checkForUpdates();
    };

    if (document.readyState === "complete") {
      void handleRegistration();
    } else {
      window.addEventListener("load", handleRegistration, { once: true });
    }

    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("online", handleOnline);
    intervalId = setInterval(() => {
      void checkForUpdates();
    }, UPDATE_CHECK_INTERVAL_MS);

    return () => {
      window.removeEventListener("load", handleRegistration);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("online", handleOnline);
      if ("serviceWorker" in navigator) {
        navigator.serviceWorker.removeEventListener(
          "controllerchange",
          onControllerChange
        );
      }
      if (intervalId) clearInterval(intervalId);
    };
  }, []);

  return null;
}
