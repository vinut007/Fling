import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../lib/auth";
import { errorMessage } from "../lib/api";
import { usePageMeta } from "../lib/meta";

export default function Login() {
  usePageMeta("Sign in · Fling", "Sign in to manage your transfers and extend link life to 15 days.");
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setBusy(true);
    setError("");
    try {
      await login(email, password);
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
          <span className="kicker reveal">Counter — return visit</span>
          <h1 className="display-lg reveal reveal-1" style={{ margin: "1rem 0 1.4rem" }}>
            Sign in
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
              <span>Password</span>
              <input
                className="input"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && email && password && submit()}
              />
            </label>

            <button
              className="btn btn--accent btn--wide"
              disabled={!email || !password || busy}
              onClick={submit}
            >
              {busy ? "Checking…" : "Sign in ▸"}
            </button>

            <p className="mono muted center" style={{ marginTop: "1.2rem", fontSize: "0.7rem" }}>
              No account yet?{" "}
              <Link to="/register" style={{ color: "var(--orange-deep)" }}>
                Create one free
              </Link>
            </p>
          </div>

          <p className="mono muted center" style={{ marginTop: "1.2rem", fontSize: "0.68rem" }}>
            Accounts only extend expiry to 15 days and unlock the dashboard — sending never
            requires one.
          </p>
        </div>
      </div>
    </section>
  );
}
