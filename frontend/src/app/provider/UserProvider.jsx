import { useCallback, useEffect, useMemo, useState } from "react";
import { UserContext } from "./UserContext";
import { initializeAuth } from "../../infrastructure/api/axios";
import { getCurrentUserApi } from "../../features/auth/api/authApi";
import { tokenManager } from "../../services/tokenManager";

export function UserProvider({ children }) {
    const [user, setUser] = useState(null);
    const [loading, setLoading] = useState(true);

    const refreshUser = useCallback(async () => {
        try {
            const profileData = await getCurrentUserApi();
            setUser(profileData);
            return profileData;
        } catch {
            setUser(null);
            return null;
        }
    }, []);

    const updateUser = useCallback((updates) => {
        if (!updates) return;

        setUser((prev) => (prev ? { ...prev, ...updates } : updates));
    }, []);

    const logout = useCallback(() => {
        tokenManager.clearTokens();
        setUser(null);
        window.dispatchEvent(new Event("auth:logout"));
    }, []);

    useEffect(() => {
        let isMounted = true;

        async function bootstrapSession() {
            const restored = await initializeAuth();

            if (!isMounted) return;

            if (restored) {
                try {
                    const profileData = await getCurrentUserApi();
                    if (isMounted) {
                        setUser(profileData);
                    }
                } catch {
                    if (isMounted) {
                        setUser(null);
                    }
                }
            }

            if (isMounted) {
                setLoading(false);
            }
        }

        bootstrapSession();

        return () => {
            isMounted = false;
        };
    }, []);

    useEffect(() => {
        const handleForcedLogout = () => {
            setUser(null);
        };

        window.addEventListener("auth:logout", handleForcedLogout);
        return () => {
            window.removeEventListener("auth:logout", handleForcedLogout);
        };
    }, []);

    const value = useMemo(
        () => ({
            user,
            role: user?.role || null,
            isSuperAdmin: Boolean(user?.role === "ADMIN" && user?.is_super_admin),
            isAuthenticated: Boolean(user),
            loading,
            setUser,
            updateUser,
            refreshUser,
            logout,
        }),
        [user, loading, updateUser, refreshUser, logout]
    );

    return (
        <UserContext.Provider value={value}>
            {children}
        </UserContext.Provider>
    );
}
