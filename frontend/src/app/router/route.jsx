
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { lazy, Suspense } from "react";


// =========================
// AUTH
// =========================
const LoginPage = lazy(() => import("../../features/auth/pages/LoginPage"));
const RegisterPage = lazy(() => import("../../features/auth/pages/RegisterPage"));
const VerifyEmail = lazy(() => import("../../features/auth/pages/VerifyEmailPage"));
const ForgotPassword = lazy(() => import("../../features/auth/pages/ForgotPassword"));
const ResetPassword = lazy(() => import("../../features/auth/pages/ResetPassword"));

// =========================
// GUEST
// =========================
const GuestLayout = lazy(() => import("../../features/guest/GuestLayout"));
const HomePage = lazy(() => import("../../features/guest/home/pages/Home"));
const GuestPropertyDetailPage = lazy(() =>
    import("../../features/guest/properties/pages/PropertyDetailPage")
);
const BookingConfirmationPage = lazy(() =>
    import("../../features/guest/bookings/pages/BookingConfirmationPage")
);

// =========================
// OWNER
// =========================
const OwnerLayout = lazy(() => import("../../features/owner/OwnerLayout"));

const OverviewPage = lazy(() =>
    import("../../features/owner/overview/pages/Overview")
);

const MyPropertiesPage = lazy(() =>
    import("../../features/owner/properties/pages/Properties")
);

const AddPropertyPage = lazy(() =>
    import("../../features/owner/properties/pages/AddProperty")
);

const OwnerProfilePage = lazy(() => import("../../features/owner/profile/pages/OwnerProfile"))

// =========================
// ADMIN
// =========================
const AdminLayout = lazy(() =>
    import("../../features/admin/AdminLayout")
);

const UserManagement = lazy(() =>
    import("../../features/admin/users/pages/UserManagement")
);

const AdminOverviewPage = lazy(() =>
    import("../../features/admin/overview/pages/AdminOverview")
);

const AdminPropertiesPage = lazy(() =>
    import("../../features/admin/properties/pages/AdminProperties")
)

const PropertyApprovalPage = lazy(() =>
    import("../../features/admin/properties/pages/PropertyApproval")
)

const UpdatePropertyPage = lazy(() => import("../../features/shared/pages/UpdatePropertyPage"))

const CreateAdminPage = lazy(() => import("../../features/admin/users/pages/CreateAdmin"))

const AdminProfilePage = lazy(() => import("../../features/admin/profile/pages/AdminProfile"))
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

                    {/* Guest / User */}
                    <Route element={<GuestLayout />}>
                        <Route path="/home" element={<HomePage />} />
                        <Route
                            path="/properties/:propertyId"
                            element={<GuestPropertyDetailPage />}
                        />
                        <Route
                            path="/bookings/:bookingId/confirmation"
                            element={<BookingConfirmationPage />}
                        />
                    </Route>

                    {/* Admin */}
                    <Route path="/admin" element={<AdminLayout />}>
                        <Route
                            index
                            element={<Navigate to="overview" replace />}
                        />

                        <Route path="users" element={<UserManagement />} />
                        <Route path="overview" element={<AdminOverviewPage />} />
                        <Route path="properties" element={<AdminPropertiesPage />} />
                        <Route path="property-approval" element={<PropertyApprovalPage />} />
                        <Route path="profile" element={<AdminProfilePage />} />
                    </Route>
                    <Route path="admin/create-admin" element={<CreateAdminPage />} />

                    {/* Owner */}
                    <Route path="/owner" element={<OwnerLayout />}>
                        <Route
                            index
                            element={<Navigate to="overview" replace />}
                        />

                        <Route path="overview" element={<OverviewPage />} />
                        <Route path="my-properties" element={<MyPropertiesPage />} />
                        <Route path="profile" element={<OwnerProfilePage />} />
                    </Route>

                    {/* Owner Add Property */}
                    <Route
                        path="/owner/add-property"
                        element={<AddPropertyPage />}
                    />
                    <Route
                        path="/update/property/:propertyId"
                        element={<UpdatePropertyPage />}
                    />
                    {/* Fallback */}
                    <Route
                        path="*"
                        element={<Navigate to="/login" replace />}
                    />

                </Routes>
            </Suspense>
        </BrowserRouter>
    );
}

export default AppRoutes;
