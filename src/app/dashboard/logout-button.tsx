"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";
import { clearCheckoutAttempt, type SessionStorageLike } from "./billing/checkout-attempt";

type LogoutButtonProps = {
  label?: string;
  pendingLabel?: string;
};

function getCheckoutStorage(): SessionStorageLike | null {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

export default function LogoutButton({
  label = "Sign out",
  pendingLabel = "Signing out...",
}: LogoutButtonProps) {
  const router = useRouter();
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  async function handleLogout() {
    if (isSigningOut) return;

    setIsSigningOut(true);
    setErrorMessage("");

    try {
      const result = await authClient.signOut();

      if (result.error) {
        setErrorMessage("Sign out failed. Please try again.");
        return;
      }

      clearCheckoutAttempt(getCheckoutStorage());

      router.replace("/login?loggedOut=1");
      router.refresh();
    } catch {
      setErrorMessage("Unable to connect. Please try again.");
    } finally {
      setIsSigningOut(false);
    }
  }

  return (
    <div className="vq-dashboard-logout">
      <button
        type="button"
        onClick={handleLogout}
        disabled={isSigningOut}
      >
        {isSigningOut ? pendingLabel : label}
      </button>

      {errorMessage ? (
        <p role="alert">{errorMessage}</p>
      ) : null}
    </div>
  );
}
