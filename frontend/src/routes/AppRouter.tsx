import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { CheckoutPage } from "../pages/attendee/CheckoutPage";
import { MyTicketsPage } from "../pages/attendee/MyTicketsPage";
import { OrdersPage } from "../pages/attendee/OrdersPage";
import { TicketPassPage } from "../pages/attendee/TicketPassPage";
import { LoginPage } from "../pages/auth/LoginPage";
import { RegisterPage } from "../pages/auth/RegisterPage";
import { OrganizerDashboardPage } from "../pages/organizer/OrganizerDashboardPage";
import { OrganizerEventFormPage } from "../pages/organizer/OrganizerEventFormPage";
import { OrganizerEventManagePage } from "../pages/organizer/OrganizerEventManagePage";
import { OrganizerEventsPage } from "../pages/organizer/OrganizerEventsPage";
import { OrganizerSalesPage } from "../pages/organizer/OrganizerSalesPage";
import { OrganizerSettingsPage } from "../pages/organizer/OrganizerSettingsPage";
import { OrganizerUsersPage } from "../pages/organizer/OrganizerUsersPage";
import { EventDetailPage } from "../pages/public/EventDetailPage";
import { LandingPage } from "../pages/public/LandingPage";
import { StaffEventsPage } from "../pages/staff/StaffEventsPage";
import { StaffScannerPage } from "../pages/staff/StaffScannerPage";
import { StaffSellTicketPage } from "../pages/staff/StaffSellTicketPage";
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

        {/* Attendee Routes */}
        <Route
          path="/checkout/:orderId"
          element={
            <ProtectedRoute allowedRoles={["ATTENDEE"]}>
              <CheckoutPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/orders"
          element={
            <ProtectedRoute allowedRoles={["ATTENDEE"]}>
              <OrdersPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/tickets"
          element={
            <ProtectedRoute allowedRoles={["ATTENDEE"]}>
              <MyTicketsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/tickets/:id"
          element={
            <ProtectedRoute allowedRoles={["ATTENDEE"]}>
              <TicketPassPage />
            </ProtectedRoute>
          }
        />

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
          path="/organizer/events"
          element={
            <ProtectedRoute allowedRoles={["ORGANIZER"]}>
              <OrganizerEventsPage />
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
        <Route
          path="/organizer/sales"
          element={
            <ProtectedRoute allowedRoles={["ORGANIZER"]}>
              <OrganizerSalesPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/organizer/users"
          element={
            <ProtectedRoute allowedRoles={["ORGANIZER"]}>
              <OrganizerUsersPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/organizer/settings"
          element={
            <ProtectedRoute allowedRoles={["ORGANIZER"]}>
              <OrganizerSettingsPage />
            </ProtectedRoute>
          }
        />

        {/* Door Staff Routes */}
        <Route
          path="/staff"
          element={
            <ProtectedRoute allowedRoles={["DOOR_STAFF"]}>
              <StaffEventsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/staff/events/:eventId/scan"
          element={
            <ProtectedRoute allowedRoles={["DOOR_STAFF"]}>
              <StaffScannerPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/staff/events/:eventId/sell"
          element={
            <ProtectedRoute allowedRoles={["DOOR_STAFF"]}>
              <StaffSellTicketPage />
            </ProtectedRoute>
          }
        />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
