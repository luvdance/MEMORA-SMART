import { Navigate, Route, Routes } from "react-router-dom";
import { AccountProvider } from "./Shell";
import Home from "./pages/Home";
import Create from "./pages/Create";
import Script from "./pages/Script";
import Videos from "./pages/Videos";
import Plans from "./pages/Plans";
import Credits from "./pages/Credits";
import Settings from "./pages/Settings";

/**
 * Memora Pixels, the AI video studio, under /pixels/* in App.jsx.
 * Lazy-loaded there, so no other app downloads any of this.
 */
export default function PixelsApp() {
  return (
    <AccountProvider>
      <Routes>
        <Route index element={<Home />} />
        <Route path="create" element={<Create />} />
        <Route path="script" element={<Script />} />
        <Route path="videos" element={<Videos />} />
        <Route path="plans" element={<Plans />} />
        <Route path="credits" element={<Credits />} />
        <Route path="settings" element={<Settings />} />
        <Route path="*" element={<Navigate to="/pixels" replace />} />
      </Routes>
    </AccountProvider>
  );
}
