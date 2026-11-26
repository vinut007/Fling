import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../lib/auth";
import { errorMessage } from "../lib/api";
import { usePageMeta } from "../lib/meta";

export default function Register() {
  usePageMeta(
    "Create a free account · Fling",
    "Free account: 15-day link expiry, download tracking and a dashboard for everything you send.",
  );
  const { register } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setBusy(true);
    setError("");
    try {
      await register(email, password);
      navigate("/dashboard");
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="section">
      <div className="wrap">
        <div className="auth">
          <span className="kicker reveal">Counter — open an account</span>
          <h1 className="display-lg reveal reveal-1" style={{ margin: "1rem 0 1.4rem" }}>
            Free, forever
          </h1>

          <div className="card reveal reveal-2">
            {error && <div className="alert">{error}</div>}

            <label className="field">
              <span>Email</span>
              <input
                className="input"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </label>

            <label className="field">
              <span>Password (min 8 characters)</span>
              <input
                className="input"
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && email && password && submit()}
              />
            </label>

            <button
              className="btn btn--accent btn--wide"
              disabled={!email || password.length < 8 || busy}
              onClick={submit}
            >
              {busy ? "Creating…" : "Create account ▸"}
            </button>

            <p className="mono muted center" style={{ marginTop: "1.2rem", fontSize: "0.7rem" }}>
              Already registered?{" "}
              <Link to="/login" style={{ color: "var(--orange-deep)" }}>
                Sign in
              </Link>
            </p>
          </div>

          <div className="card card--flat" style={{ marginTop: "1.2rem" }}>
            <span className="kicker">What an account adds</span>
            <ul className="manifest-list" style={{ marginTop: "0.9rem" }}>
              <li>
                <span className="mono orange">01</span>
                <span className="manifest-list__name">Links live 15 days instead of 7</span>
                <span />
                <span />
              </li>
              <li>
                <span className="mono orange">02</span>
                <span className="manifest-list__name">Dashboard of every transfer you sent</span>
                <span />
                <span />
              </li>
              <li>
                <span className="mono orange">03</span>
                <span className="manifest-list__name">Download counts + delete anytime</span>
                <span />
                <span />
              </li>
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}
