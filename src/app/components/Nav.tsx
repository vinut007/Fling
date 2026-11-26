import { useState } from "react";
import { Link, NavLink } from "react-router-dom";
import { useAuth } from "../lib/auth";

export default function Nav() {
  const [open, setOpen] = useState(false);
  const { user, logout } = useAuth();

  const close = () => setOpen(false);

  return (
    <header className="nav">
      <div className="wrap nav__inner">
        <Link to="/" className="brand" onClick={close}>
          <span className="brand__mark">F▸</span>
          Fling
        </Link>
        <button
          className="nav__burger"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-label="Menu"
        >
          {open ? "Close" : "Menu"}
        </button>

        <nav className={`nav__links ${open ? "is-open" : ""}`}>
          <NavLink
            to="/"
            end
            className={({ isActive }) => `nav__link ${isActive ? "is-active" : ""}`}
            onClick={close}
          >
            Send files
          </NavLink>
          <NavLink
            to="/p2p/send"
            className={({ isActive }) => `nav__link ${isActive ? "is-active" : ""}`}
            onClick={close}
          >
            Quick transfer
          </NavLink>
          <NavLink
            to="/faq"
            className={({ isActive }) => `nav__link ${isActive ? "is-active" : ""}`}
            onClick={close}
          >
            FAQ
          </NavLink>

          {user ? (
            <>
              <NavLink
                to="/dashboard"
                className={({ isActive }) => `nav__link ${isActive ? "is-active" : ""}`}
                onClick={close}
              >
                Dashboard
              </NavLink>
              <button
                className="btn btn--sm btn--ghost"
                onClick={() => {
                  logout();
                  close();
                }}
              >
                Sign out
              </button>
            </>
          ) : (
            <>
              <NavLink to="/login" className="nav__link" onClick={close}>
                Sign in
              </NavLink>
              <Link to="/register" className="btn btn--sm" onClick={close}>
                Create account
              </Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
