import { useCallback, useState } from "react";
import { useNavigate } from "react-router-dom";

import { useUser } from "../../../app/provider/UserContext";
import { tokenManager } from "../../../services/tokenManager";
import { getGoogleAuthConfigApi, googleAuthApi } from "../api/authApi";

const GSI_SCRIPT_SRC = "https://accounts.google.com/gsi/client";

let gsiScriptPromise = null;
let cachedClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID || "";

function loadGoogleIdentityScript() {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("Google Sign-In is only available in the browser."));
  }

  if (window.google?.accounts?.oauth2) {
    return Promise.resolve();
  }

  if (gsiScriptPromise) {
    return gsiScriptPromise;
  }

  gsiScriptPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${GSI_SCRIPT_SRC}"]`);
    if (existing) {
      existing.addEventListener("load", () => resolve(), { once: true });
      existing.addEventListener(
        "error",
        () => {
          gsiScriptPromise = null;
          reject(new Error("Failed to load Google Sign-In script."));
        },
        { once: true }
      );
      return;
    }

    const script = document.createElement("script");
    script.src = GSI_SCRIPT_SRC;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => {
      gsiScriptPromise = null;
      reject(new Error("Failed to load Google Sign-In script."));
    };
    document.head.appendChild(script);
  });

  return gsiScriptPromise;
}

async function resolveGoogleClientId() {
  if (cachedClientId) {
    return cachedClientId;
  }

  const data = await getGoogleAuthConfigApi();
  if (!data?.client_id) {
    throw new Error("Google Sign-In is not configured.");
  }

  cachedClientId = data.client_id;
  return cachedClientId;
}

function getApiErrorMessage(err) {
  const responseData = err?.response?.data;
  const apiError = responseData?.error;

  return (
    apiError?.message ||
    responseData?.detail ||
    responseData?.non_field_errors?.[0] ||
    err?.message ||
    "Unable to sign in with Google. Please try again."
  );
}

export function useGoogleAuth({ onError } = {}) {
  const navigate = useNavigate();
  const { setUser, logout } = useUser();
  const [googleLoading, setGoogleLoading] = useState(false);

  const signInWithGoogle = useCallback(
    async ({ role } = {}) => {
      if (googleLoading) return;

      setGoogleLoading(true);
      onError?.("");

      try {
        const [, clientId] = await Promise.all([
          loadGoogleIdentityScript(),
          resolveGoogleClientId(),
        ]);

        const oauth2 = window.google?.accounts?.oauth2;
        if (!oauth2?.initCodeClient) {
          throw new Error("Google Sign-In failed to initialize.");
        }

        const code = await new Promise((resolve, reject) => {
          const client = oauth2.initCodeClient({
            client_id: clientId,
            scope: "openid email profile",
            ux_mode: "popup",
            callback: (response) => {
              if (response?.error) {
                reject(
                  new Error(
                    response.error_description || "Google authentication was cancelled."
                  )
                );
                return;
              }

              if (!response?.code) {
                reject(new Error("Google did not return an authorization code."));
                return;
              }

              resolve(response.code);
            },
            error_callback: (err) => {
              if (err?.type === "popup_closed") {
                reject(new Error("Google sign-in popup was closed."));
                return;
              }
              if (err?.type === "popup_failed_to_open") {
                reject(
                  new Error(
                    "Unable to open Google sign-in popup. Please allow popups and try again."
                  )
                );
                return;
              }
              reject(new Error("Google sign-in failed. Please try again."));
            },
          });

          client.requestCode();
        });

        const payload = role ? { code, role } : { code };
        const data = await googleAuthApi(payload);

        if (!data.tokens?.access || !data.tokens?.refresh) {
          throw new Error("Invalid authentication response.");
        }

        if (!data.user?.role) {
          throw new Error("User role is missing.");
        }

        tokenManager.setTokens(data.tokens);
        setUser(data.user);

        switch (data.user.role) {
          case "ADMIN":
            navigate("/admin", { replace: true });
            break;
          case "OWNER":
            navigate("/owner/overview", { replace: true });
            break;
          case "GUEST":
            navigate("/home", { replace: true });
            break;
          default:
            logout();
            onError?.("Your account has an invalid role. Please contact support.");
        }
      } catch (err) {
        onError?.(getApiErrorMessage(err));
      } finally {
        setGoogleLoading(false);
      }
    },
    [googleLoading, navigate, setUser, logout, onError]
  );

  return { signInWithGoogle, googleLoading };
}
