"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";

export default function LogoutButton() {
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
        {isSigningOut ? "Signing out..." : "Sign out"}
      </button>

      {errorMessage ? (
        <p role="alert">{errorMessage}</p>
      ) : null}
    </div>
  );
}