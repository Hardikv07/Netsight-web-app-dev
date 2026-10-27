import { createBrowserRouter } from "react-router-dom";
import { DocumentationPage } from "./pages/DocumentationPage";
import { SignUpPage } from "./pages/SignUpPage";
import { LoginPage } from "./pages/LoginPage";
import { ForgotPasswordPage } from "./pages/ForgotPasswordPage";
import { ResetPasswordPage } from "./pages/ResetPasswordPage";
import { SetupWizard } from "./pages/SetupWizard";
import { DevicesPage } from "./pages/DevicesPage";
import { DeviceDetailsPage } from "./pages/DeviceDetailsPage";
import { AlertsPage } from "./pages/AlertsPage";
import { UserManagementPage } from "./pages/UserManagementPage";
import { SettingsPage } from "./pages/SettingsPage";
import { AuditLogsPage } from "./pages/AuditLogsPage";
import { VerifyEmailPage } from "./pages/VerifyEmailPage";
import { AppLayout } from "./components/AppLayout";
import { ProtectedRoute } from "./components/ProtectedRoute";
import { PublicRoute } from "./components/PublicRoute";

export const router = createBrowserRouter([
    {
        path: "/docs",
        element: <DocumentationPage />,
    },
    {
        path: "/signup",
        element: (
            <PublicRoute>
                <SignUpPage />
            </PublicRoute>
        ),
    },
    {
        path: "/verify-email",
        element: (
            <PublicRoute>
                <VerifyEmailPage />
            </PublicRoute>
        ),
    },
    {
        path: "/login",
        element: (
            <PublicRoute>
                <LoginPage />
            </PublicRoute>
        ),
    },
    {
        path: "/forgot-password",
        element: (
            <PublicRoute>
                <ForgotPasswordPage />
            </PublicRoute>
        ),
    },
    {
        path: "/reset-password",
        element: (
            <PublicRoute>
                <ResetPasswordPage />
            </PublicRoute>
        ),
    },
    {
        path: "/setup",
        element: (
            <ProtectedRoute>
                <SetupWizard />
            </ProtectedRoute>
        ),
    },
    {
        path: "/app",
        element: (
            <ProtectedRoute>
                <AppLayout />
            </ProtectedRoute>
        ),
        children: [
            { path: "devices", Component: DevicesPage },
            { path: "devices/:deviceId", Component: DeviceDetailsPage },
            { path: "alerts", Component: AlertsPage },
            { path: "users", Component: UserManagementPage },
            { path: "settings", Component: SettingsPage },
            { path: "audit", Component: AuditLogsPage },
        ],
    },
]);
