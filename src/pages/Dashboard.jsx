import { Suspense } from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import Overview from "./dashboard/Overview";
import Profile from "./dashboard/Profile";
import CVBuilder from "./CVBuilder";
import DashboardLayout from "../components/DashboardLayout";
import MyWorks from "./dashboard/MyWorks";
import Payments from "./dashboard/Payments";
import lazyPage from "../utils/lazyPage";

// The formatter engine is large: load it only when someone opens the app.
const FormatterApp = lazyPage(() => import("../project-formatter/app/FormatterApp.jsx"));




function ComingSoon({ name }) { 
  return (
    <DashboardLayout title={name} subtitle="This app is coming soon">
      <div style={{ textAlign: "center", padding: "80px 20px" }}>
        <div style={{ fontSize: "3rem", marginBottom: "16px" }}>🚀</div>
        <h2 style={{ fontSize: "1.5rem", fontWeight: 800, marginBottom: "8px" }}>{name} is Coming Soon</h2>
        <p style={{ color: "#888" }}>We're working hard on this. Check back soon!</p>
      </div>
    </DashboardLayout>
  );
}

export default function Dashboard() {
  return (
    <Routes>
      <Route index element={<Overview />} />
      <Route path="my-works" element={<MyWorks />} />
      <Route path="profile" element={<Profile />} />
      <Route path="cv-builder" element={<CVBuilder />} />
      <Route path="project-pilot" element={<Suspense fallback={null}><FormatterApp /></Suspense>} />
      {/* The old address keeps working. */}
      <Route path="project-formatter" element={<Navigate to="/dashboard/project-pilot" replace />} />
      <Route path="web-builder" element={<ComingSoon name="Website Builder" />} />
      <Route path="app-builder" element={<ComingSoon name="Mobile App Builder" />} />
      {/* Data Analysis is now a course inside the Academy, not a standalone
          app. Redirect so any old link or bookmark still lands somewhere. */}
      <Route path="data-analysis" element={<Navigate to="/academy" replace />} />
      <Route path="ai-automation" element={<ComingSoon name="AI Automation" />} />
      <Route path="settings" element={<ComingSoon name="Settings" />} />
      <Route path="payments" element={<Payments />} />
    </Routes>
  );
}