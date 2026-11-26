import { Navigate, Route, Routes } from "react-router-dom";
import Layout from "./components/Layout";
import { useAuth } from "./lib/auth";
import type { ReactNode } from "react";

import Home from "./pages/Home";
import Download from "./pages/Download";
import P2PSend from "./pages/P2PSend";
import P2PReceive from "./pages/P2PReceive";
import Login from "./pages/Login";
import Register from "./pages/Register";
import Dashboard from "./pages/Dashboard";
import NotFound from "./pages/NotFound";

// Content / SEO pages
import FaqPage from "./pages/Faq";
import About from "./pages/About";
import WetransferAlternative from "./pages/WetransferAlternative";
import SendLargeFiles from "./pages/SendLargeFiles";
import P2PFileTransfer from "./pages/P2PFileTransfer";
import PasswordProtect from "./pages/PasswordProtect";
import Privacy from "./pages/Privacy";
import Terms from "./pages/Terms";

function RequireAuth({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (!user) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="/d/:id" element={<Download />} />
        <Route path="/p2p/send" element={<P2PSend />} />
        <Route path="/p2p/receive" element={<P2PReceive />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route
          path="/dashboard"
          element={
            <RequireAuth>
              <Dashboard />
            </RequireAuth>
          }
        />

        <Route path="/faq" element={<FaqPage />} />
        <Route path="/about" element={<About />} />
        <Route path="/wetransfer-alternative" element={<WetransferAlternative />} />
        <Route path="/how-to-send-large-files" element={<SendLargeFiles />} />
        <Route path="/p2p-file-transfer" element={<P2PFileTransfer />} />
        <Route path="/password-protect-file-sharing" element={<PasswordProtect />} />
        <Route path="/privacy" element={<Privacy />} />
        <Route path="/terms" element={<Terms />} />

        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
