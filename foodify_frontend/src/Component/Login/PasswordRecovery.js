import { API_BASE_URL } from '../../apiBase';
import React, { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import "./PasswordRecovery.css";

const API = `${API_BASE_URL}/api/user`;

const PasswordRecovery = ({ reset = false }) => {
  const { uid, token } = useParams();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [password2, setPassword2] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    setMessage("");
    setError("");
    if (reset && password !== password2) {
      setError("Passwords do not match.");
      return;
    }
    setLoading(true);
    try {
      const endpoint = reset ? `${API}/reset-password/${uid}/${token}/` : `${API}/forgot-password/`;
      const body = reset ? { password, password2 } : { email };
      const response = await fetch(endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(Object.values(result).flat().join(" ") || "Request failed. Please try again.");
      setMessage(reset ? "Password updated. You can now sign in." : result.msg);
      if (reset) setTimeout(() => navigate("/login"), 1200);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  };

  return <main className="password_recovery">
    <form onSubmit={submit}>
      <p className="recovery_eyebrow">FOODIFY ACCOUNT</p>
      <h1>{reset ? "Choose a new password" : "Forgot your password?"}</h1>
      <p>{reset ? "Use a strong password you have not used before." : "Enter your account email and we’ll send a reset link if it matches an account."}</p>
      {!reset ? <label>Email<input type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} /></label> : <>
        <label>New password<input type="password" autoComplete="new-password" minLength="8" required value={password} onChange={(event) => setPassword(event.target.value)} /></label>
        <label>Confirm password<input type="password" autoComplete="new-password" minLength="8" required value={password2} onChange={(event) => setPassword2(event.target.value)} /></label>
      </>}
      {message && <p className="recovery_success" role="status">{message}</p>}
      {error && <p className="recovery_error" role="alert">{error}</p>}
      <button disabled={loading}>{loading ? "Please wait…" : reset ? "Reset password" : "Send reset link"}</button>
      <Link to="/login">Back to sign in</Link>
    </form>
  </main>;
};

export default PasswordRecovery;
