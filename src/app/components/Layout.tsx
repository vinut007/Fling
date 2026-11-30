import { Outlet, useLocation } from "react-router-dom";
import { useEffect } from "react";
import Nav from "./Nav";
import Footer from "./Footer";

const TICKER = [
  "No sign-up required",
  "Up to 500 MB per transfer",
  "Links expire in 7 days",
  "Optional password lock",
  "P2P mode: no size limit",
  "Zero egress fees, forever",
  "Files auto-deleted on schedule",
  "No ads Â· No AI training on your data",
];

export default function Layout() {
  const { pathname } = useLocation();

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
  }, [pathname]);

  return (
    <>
      <Nav />
      <div className="ticker" aria-hidden="true">
        <div className="ticker__track">
          {[...TICKER, ...TICKER].map((t, i) => (
            <span key={i}>{t}</span>
          ))}
        </div>
      </div>
      <main>
        <Outlet />
      </main>
      <Footer />
    </>
  );
}

