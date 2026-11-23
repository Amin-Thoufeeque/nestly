import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";

import LoginPage from "../features/auth/pages/LoginPage";
import RegisterPage from "../features/auth/pages/RegisterPage";
import VerifyEmail from "../features/auth/pages/VerifyEmailPage";
import UserManagement from "../features/admin/users/pages/UserManagement";
import ForgotPassword from "../features/auth/pages/ForgotPassword";
import ResetPassword from "../features/auth/pages/ResetPassword";
import { useEffect, useState } from "react";
import { initializeAuth } from "../infrastructure/api/axios";
import HomePage from "../features/guest/home/pages/Home";

function App() {
  const [authInitialized, setAuthInitialized] =
    useState(false);

  useEffect(() => {
    async function initialize() {
      await initializeAuth();
      setAuthInitialized(true);
    }

    initialize();
  }, []);

  if (!authInitialized) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#091512] text-[#d8e2dd]">
        <p>Loading session...</p>
      </div>
    );
  }
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
        <Route path="/verify-email" element={<VerifyEmail />} />
        <Route path="/admin" element={<UserManagement />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route path="/home" element={<HomePage />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
/*
<BrowserRouter>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    </BrowserRouter>
*/