import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { LoginPage } from "../pages/auth/LoginPage";
import { RegisterPage } from "../pages/auth/RegisterPage";
import { OrganizerDashboardPage } from "../pages/organizer/OrganizerDashboardPage";
import { OrganizerEventFormPage } from "../pages/organizer/OrganizerEventFormPage";
import { OrganizerEventManagePage } from "../pages/organizer/OrganizerEventManagePage";
import { EventDetailPage } from "../pages/public/EventDetailPage";
import { LandingPage } from "../pages/public/LandingPage";
import { ProtectedRoute } from "./ProtectedRoute";

export function AppRouter() {
  return (
    <BrowserRouter>
      <Routes>
        {/* Public Routes */}
        <Route path="/" element={<LandingPage />} />
        <Route path="/events/:id" element={<EventDetailPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />

        {/* Organizer Routes */}
        <Route
          path="/organizer"
          element={
            <ProtectedRoute allowedRoles={["ORGANIZER"]}>
              <OrganizerDashboardPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/organizer/events/new"
          element={
            <ProtectedRoute allowedRoles={["ORGANIZER"]}>
              <OrganizerEventFormPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/organizer/events/:id"
          element={
            <ProtectedRoute allowedRoles={["ORGANIZER"]}>
              <OrganizerEventManagePage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/organizer/events/:id/edit"
          element={
            <ProtectedRoute allowedRoles={["ORGANIZER"]}>
              <OrganizerEventFormPage />
            </ProtectedRoute>
          }
        />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
