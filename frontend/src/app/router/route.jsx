import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { lazy, Suspense } from "react";

// Lazy-loaded pages
const LoginPage = lazy(() => import("../../features/auth/pages/LoginPage"));
const RegisterPage = lazy(() => import("../../features/auth/pages/RegisterPage"));
const VerifyEmail = lazy(() => import("../../features/auth/pages/VerifyEmailPage"));
const ForgotPassword = lazy(() => import("../../features/auth/pages/ForgotPassword"));
const ResetPassword = lazy(() => import("../../features/auth/pages/ResetPassword"));
const AddPropertyPage = lazy(() =>
    import("../../features/owner/properties/pages/AddProperty")
);
const OverviewPage = lazy(() =>
    import("../../features/owner/overview/pages/Overview")
);

const MyPropertiesPage = lazy(() =>
    import("../../features/owner/properties/pages/Properties")
);

const OwnerLayout = lazy(() =>
    import("../../features/owner/OwnerLayout")
);

const UserManagement = lazy(() =>
    import("../../features/admin/users/pages/UserManagement")
);

const HomePage = lazy(() =>
    import("../../features/guest/home/pages/Home")
);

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
                    {/* Auth */}
                    <Route path="/login" element={<LoginPage />} />
                    <Route path="/register" element={<RegisterPage />} />
                    <Route path="/verify-email" element={<VerifyEmail />} />
                    <Route path="/forgot-password" element={<ForgotPassword />} />
                    <Route path="/reset-password" element={<ResetPassword />} />

                    {/* Admin */}
                    <Route path="/admin" element={<UserManagement />} />

                    {/* Guest */}
                    <Route path="/home" element={<HomePage />} />

                    {/* Owner */}
                    <Route path="/owner" element={<OwnerLayout />}>
                        <Route index element={<Navigate to="overview" replace />} />
                        <Route path="overview" element={<OverviewPage />} />
                        <Route path="my-properties" element={<MyPropertiesPage />} />
                    </Route>
                    <Route
                        path="/owner/add-property"
                        element={<AddPropertyPage />}
                    />

                    {/* Fallback */}
                    <Route path="*" element={<Navigate to="/login" replace />} />
                </Routes>
            </Suspense>
        </BrowserRouter>
    );
}

export default AppRoutes;