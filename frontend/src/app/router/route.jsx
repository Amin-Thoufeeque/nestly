import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { lazy, Suspense } from "react";

// Lazy-loaded pages
const LoginPage = lazy(() => import("../../features/auth/pages/LoginPage"));
const RegisterPage = lazy(() => import("../../features/auth/pages/RegisterPage"));
const VerifyEmail = lazy(() => import("../../features/auth/pages/VerifyEmailPage"));
const ForgotPassword = lazy(() => import("../../features/auth/pages/ForgotPassword"));
const ResetPassword = lazy(() => import("../../features/auth/pages/ResetPassword"));

const UserManagement = lazy(() =>
    import("../../features/admin/users/pages/UserManagement")
);

const HomePage = lazy(() => import("../../features/guest/home/pages/Home"));

// Loading fallback
function PageLoader() {
    return (
        <div className="flex min-h-screen items-center justify-center bg-[#091512] text-[#d8e2dd]">
            <p>Loading page...</p>
        </div>
    );
}

function AppRoutes() {
    return (
        <BrowserRouter>
            <Suspense fallback={<PageLoader />}>
                <Routes>
                    <Route path="/login" element={<LoginPage />} />
                    <Route path="/register" element={<RegisterPage />} />
                    <Route path="/verify-email" element={<VerifyEmail />} />

                    <Route path="/forgot-password" element={<ForgotPassword />} />
                    <Route path="/reset-password" element={<ResetPassword />} />

                    <Route path="/admin" element={<UserManagement />} />
                    <Route path="/home" element={<HomePage />} />

                    <Route path="*" element={<Navigate to="/login" replace />} />
                </Routes>
            </Suspense>
        </BrowserRouter>
    );
}

export default AppRoutes;