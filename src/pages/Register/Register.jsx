import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { registerUser } from "../../api/auth";
import AuthLayout from "../../components/AuthLayout/AuthLayout";
import Icon from "../../components/Icon/Icon";
import PasswordChecklist from "../../components/PasswordInput/PasswordChecklist";
import PasswordInput from "../../components/PasswordInput/PasswordInput";
import ResendVerification from "../../components/ResendVerification/ResendVerification";
import { saveToken } from "../../utils/auth";
import { passwordProblem } from "../../utils/password";
import { errorText } from "../../api/client";
import "../../styles/auth.css";

function Register() {
  const navigate = useNavigate();
  // Where Login would send them back to (the page that asked them to sign in); the same check as Login:
  // only a path on this site, never "//other.site".
  const from = useLocation().state?.from;
  const returnTo = typeof from === "string" && from.startsWith("/") && !from.startsWith("//") ? from : "/";

  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [acceptTerms, setAcceptTerms] = useState(false);

  const [error, setError] = useState("");
  // The address the confirmation link went to, once the account exists.
  const [sentTo, setSentTo] = useState("");
  const [loading, setLoading] = useState(false);

  function validateForm() {
    if (!username.trim()) return "Username is required.";
    if (!email.trim()) return "Email is required.";
    if (!password) return "Password is required.";
    const problem = passwordProblem(password);
    if (problem) return problem;
    if (password !== confirmPassword) return "Passwords do not match.";
    if (!acceptTerms) return "To create an account, confirm your age and accept the terms.";
    return "";
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");

    const validationError = validateForm();
    if (validationError) {
      setError(validationError);
      return;
    }

    setLoading(true);

    try {
      const data = await registerUser({
        // the backend's required display name; the site shows one username
        name: username.trim(),
        username: username.trim(),
        email: email.trim(),
        password,
      });

      // No token when the backend requires e-mail verification before the first login.
      if (!data.token) {
        setSentTo(email.trim());
        return;
      }

      saveToken(data.token);
      navigate(returnTo, { replace: true });
    } catch (err) {
      console.error(err);
      setError(errorText(err, "Registration failed."));
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthLayout title="Create an account" subtitle="It's free and takes a minute.">
      <div className="auth-card">
        {sentTo ? (
          <div className="auth-inbox">
            <Icon name="mail" className="auth-inbox-icon" />
            <h2 className="auth-inbox-title">Check your inbox</h2>
            <p>
              We've sent a confirmation link to <strong>{sentTo}</strong>. Open it to activate your account,
              then log in. If it isn't there in a few minutes, check the spam folder.
            </p>
            <ResendVerification email={sentTo} startCooling />
          </div>
        ) : (
        <form onSubmit={handleSubmit} className="auth-form">
          <div className="auth-field">
            <label htmlFor="username" className="auth-label">Username</label>
            <input
              id="username"
              type="text"
              className="auth-input"
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              autoComplete="username"
            />
          </div>

          <div className="auth-field">
            <label htmlFor="email" className="auth-label">Email</label>
            <input
              id="email"
              type="email"
              className="auth-input"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              autoComplete="email"
            />
          </div>

          <div className="auth-field">
            <label htmlFor="password" className="auth-label">Password</label>
            <PasswordInput
              id="password"
              className="auth-input"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete="new-password"
              aria-describedby="password-rules"
            />
            <div id="password-rules"><PasswordChecklist password={password} /></div>
          </div>

          <div className="auth-field">
            <label htmlFor="confirmPassword" className="auth-label">Confirm Password</label>
            <PasswordInput
              id="confirmPassword"
              className="auth-input"
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              autoComplete="new-password"
            />
          </div>

          <div className="auth-field auth-checkbox-field">
            <input
              type="checkbox"
              id="terms"
              checked={acceptTerms}
              onChange={(event) => setAcceptTerms(event.target.checked)}
            />
            <label htmlFor="terms" className="auth-checkbox-label">
              I&apos;m at least 16 and accept the{" "}
              <Link to="/terms" target="_blank" className="auth-link-btn">Terms of Service</Link>
            </label>
          </div>
          {/* New tabs, so what's typed in the form isn't lost. */}
          <p className="auth-legal-note">
            See how we use your data in the{" "}
            <Link to="/privacy" target="_blank" className="auth-link-btn">Privacy Policy</Link>.
          </p>

          {error && <p role="alert" className="auth-error">{error}</p>}

          <button type="submit" className="auth-btn" disabled={loading}>
            <Icon name="user" /> {loading ? "Creating account..." : "Register"}
          </button>
        </form>
        )}

        <p className="auth-footer">
          Already have an account?{" "}
          <Link to="/login" state={{ from: returnTo }} className="auth-link-btn">
            Log in
          </Link>
        </p>
      </div>
    </AuthLayout>
  );
}

export default Register;