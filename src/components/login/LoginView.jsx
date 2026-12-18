"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BusFront,
  Check,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  GraduationCap,
  Info,
  Lock,
  Mail,
  MapPin,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import Logo from "@/components/ui/Logo";
import BootScreen from "@/components/ui/BootScreen";
import RouteAnimationPlayer from "@/components/login/RouteAnimationPlayer";
import { useAuth } from "@/components/providers/AuthProvider";
import { getDemoAccounts } from "@/lib/authService";
import { requestPasswordReset } from "@/lib/authService";
import { DEMO_PASSWORD } from "@/lib/demoSeed";
import { CAMPUS_TITLE, ROLE_HOME } from "@/lib/constants";
import styles from "./LoginView.module.css";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function accountParts(account) {
  const [first, ...rest] = String(account.label || "").split(" • ");
  return { primary: first || account.email, secondary: rest.join(" • ") };
}

function PortalCue({ tone = "dark", icon: Icon, title, path, description, accent = "blue" }) {
  const light = tone === "light";
  return (
    <div className={`${styles.portalCard} ${light ? styles.portalCardLight : ""}`}>
      <span className={`${styles.portalIcon} ${accent === "green" ? styles.portalIconGreen : ""}`} aria-hidden="true">
        <Icon size={18} strokeWidth={2.1} />
      </span>
      <span className={styles.portalText}>
        <span className={styles.portalTitle}>
          {title}
          <span className={styles.portalPath}>{path}</span>
        </span>
        <span className={styles.portalSub}>{description}</span>
      </span>
    </div>
  );
}

function CampusHighlight({ light = false, className = "" }) {
  return (
    <div className={`${styles.campusCard} ${light ? styles.campusCardLight : ""} ${className}`.trim()}>
      <span className={styles.campusIcon} aria-hidden="true">
        <GraduationCap size={19} strokeWidth={2.2} />
      </span>
      <span className={styles.campusText}>
        <span className={styles.campusName}>{CAMPUS_TITLE}</span>
        <span className={styles.campusMeta}>
          <MapPin size={13} strokeWidth={2.2} aria-hidden="true" />
          AIET College Transport · Visakhapatnam
        </span>
      </span>
    </div>
  );
}

export default function LoginView() {
  const { user, profile, loading, isPreview, signIn } = useAuth();
  const router = useRouter();

  const [mode, setMode] = useState("signin"); // "signin" | "forgot"
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState(null); // { tone: "info" | "success", text }
  const [copied, setCopied] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});

  const emailRef = useRef(null);
  const passwordRef = useRef(null);
  const submitRef = useRef(null);
  const copyTimer = useRef(null);
  const errorRef = useRef(null);

  const demo = useMemo(() => getDemoAccounts(), []);
  const featured = demo.featured;

  // Already signed in → go straight to the role dashboard.
  useEffect(() => {
    if (loading || !user || !profile) return;
    router.replace(ROLE_HOME[profile.role] || "/student");
  }, [loading, user, profile, router]);

  useEffect(() => {
    return () => {
      if (copyTimer.current) clearTimeout(copyTimer.current);
    };
  }, []);

  // Move focus to the error alert so keyboard / screen-reader users hear what failed.
  useEffect(() => {
    if (error && errorRef.current) errorRef.current.focus();
  }, [error]);

  function clearFeedback() {
    setError("");
    setFieldErrors({});
    setNotice(null);
  }

  function fillDemo(account) {
    clearFeedback();
    const nextEmail = account.email;
    setMode("signin");
    setEmail(nextEmail);
    setPassword(DEMO_PASSWORD);
    setShowPassword(false);
    setNotice({ tone: "info", text: `Demo login filled for ${nextEmail}. Press "Sign in" to continue.` });
    window.requestAnimationFrame(() => submitRef.current?.focus());
  }

  function handleFeaturedClick(account) {
    fillDemo(account);
  }

  function handleAllSelect(event) {
    const value = event.target.value;
    event.target.value = "";
    if (!value) return;
    if (value === demo.admin.email) {
      fillDemo({ email: demo.admin.email, role: "admin", label: demo.admin.full_name });
      return;
    }
    const account = demo.all.find((a) => a.email === value);
    if (account) fillDemo(account);
  }

  async function copyDemoPassword() {
    try {
      await navigator.clipboard.writeText(DEMO_PASSWORD);
      setCopied(true);
      if (copyTimer.current) clearTimeout(copyTimer.current);
      copyTimer.current = setTimeout(() => setCopied(false), 1800);
    } catch {
      setNotice({ tone: "info", text: `Demo password: ${DEMO_PASSWORD}` });
    }
  }

  function validateEmail() {
    const value = email.trim().toLowerCase();
    if (!value) {
      setFieldErrors({ email: "Enter your email address." });
      emailRef.current?.focus();
      return null;
    }
    if (!EMAIL_RE.test(value)) {
      setFieldErrors({ email: "That doesn't look like a valid email address." });
      emailRef.current?.focus();
      return null;
    }
    return value;
  }

  async function handleSignIn(event) {
    event.preventDefault();
    if (submitting) return;
    clearFeedback();

    const cleanEmail = validateEmail();
    if (!cleanEmail) return;
    if (!password) {
      setFieldErrors({ password: "Enter your password." });
      passwordRef.current?.focus();
      return;
    }

    setSubmitting(true);
    try {
      const result = await signIn(cleanEmail, password);
      const home = ROLE_HOME[result.profile?.role] || "/student";
      router.replace(home);
    } catch (err) {
      setError(err?.message || "Sign-in failed. Please try again.");
      setSubmitting(false);
    }
  }

  async function handleForgot(event) {
    event.preventDefault();
    if (submitting) return;
    clearFeedback();
    const cleanEmail = validateEmail();
    if (!cleanEmail) return;

    if (isPreview) {
      setNotice({
        tone: "info",
        text: "Preview mode has no email service. Pick a demo account below, or switch back to sign in.",
      });
      return;
    }

    setSubmitting(true);
    try {
      await requestPasswordReset(cleanEmail);
      setNotice({
        tone: "success",
        text: `If an account exists for ${cleanEmail}, a password reset link is on its way. Check your inbox.`,
      });
      setMode("signin");
    } catch (err) {
      setError(err?.message || "Could not send the reset email. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  function switchToForgot() {
    clearFeedback();
    setMode("forgot");
  }

  function switchToSignIn() {
    clearFeedback();
    setMode("signin");
    window.requestAnimationFrame(() => emailRef.current?.focus());
  }

  // While the session is loading, or an authenticated user is being redirected,
  // show the branded boot screen instead of flashing the form.
  if (loading || (user && profile)) {
    return <BootScreen label={user && profile ? "Opening your dashboard…" : "Loading AIET Bus Tracking…"} />;
  }

  const isForgot = mode === "forgot";

  return (
    <div className={styles.page}>
      {/* ── Brand panel (desktop) ─────────────────────────────── */}
      <aside className={styles.brandPanel} aria-label="About AIET Bus Tracking">
        <div className={styles.brandBackdrop} aria-hidden="true">
          <div className={styles.brandGrid} />
          <div className={styles.brandGlowA} />
          <div className={styles.brandGlowB} />
        </div>

        <div className={styles.brandInner}>
          <div className={styles.brandTop}>
            <Logo variant="dark" href={null} sub />
            <span className={styles.liveChip}>
              <span className="status-dot is-pulsing" aria-hidden="true" />
              Live demo
            </span>
          </div>

          <CampusHighlight className={styles.campusDesktop} />

          <div className={styles.brandCopy}>
            <p className={styles.eyebrow}>Live college bus tracking</p>
            <h1 className={styles.headline}>
              Know exactly <span className={styles.headlineAccent}>where your bus is.</span>
            </h1>
            <p className={styles.lede}>
              Ten AIET buses on one live map. Drivers share GPS every 3 seconds, and students watch
              their bus approach with a live ETA to their boarding stop.
            </p>
          </div>

          <div className={styles.playerBlock}>
            <div className={styles.playerFrame}>
              <RouteAnimationPlayer />
            </div>
          </div>

          <div className={styles.portalRow}>
            <PortalCue
              tone="dark"
              icon={BusFront}
              title="Bus Portal"
              path="/bus"
              description="Drivers start a trip and share live GPS"
            />
            <PortalCue
              tone="dark"
              icon={GraduationCap}
              title="Student Portal"
              path="/student"
              description="Students follow their bus and ETA"
              accent="green"
            />
          </div>

          <div className={styles.brandFoot}>
            <span>AIET Transport Office</span>
            <span className={styles.footDot} aria-hidden="true" />
            <span>OpenMoji · unDraw · Lucide · Remotion</span>
          </div>
        </div>
      </aside>

      {/* ── Sign-in panel ─────────────────────────────────────── */}
      <main id="main-content" className={styles.formPanel}>
        <div className={styles.formWrap}>
          <div className={styles.mobileTop}>
            <Logo variant="light" size="sm" href={null} />
            {isPreview ? (
              <span className="badge badge-amber">Preview mode</span>
            ) : (
              <span className="badge badge-green">
                <span className="status-dot" aria-hidden="true" />
                Connected
              </span>
            )}
          </div>

          <CampusHighlight light className={styles.campusMobile} />

          <header className={styles.formHead}>
            <p className={styles.formEyebrow}>{isForgot ? "Account recovery" : "Sign in"}</p>
            <h2 className={styles.title}>{isForgot ? "Reset your password" : "Welcome back"}</h2>
            <p className={styles.subtitle}>
              {isForgot
                ? "Enter the email linked to your AIET bus or student account and we'll send a reset link."
                : "Use your AIET bus or student account. We'll take you straight to the right dashboard."}
            </p>
          </header>

          {!isForgot ? (
            <div className={styles.portalStrip}>
              <PortalCue
                tone="light"
                icon={BusFront}
                title="Bus"
                path="/bus"
                description="For drivers"
              />
              <PortalCue
                tone="light"
                icon={GraduationCap}
                title="Student"
                path="/student"
                description="For students"
                accent="green"
              />
            </div>
          ) : null}

          {isPreview && !isForgot ? (
            <div className={`alert alert-info ${styles.formAlert}`} role="status">
              <Info size={17} aria-hidden="true" />
              <div>
                <strong>Built-in preview mode</strong>
                No backend keys detected — sign in with any demo account below to explore every screen.
              </div>
            </div>
          ) : null}

          <form
            className={styles.form}
            onSubmit={isForgot ? handleForgot : handleSignIn}
            noValidate
            aria-label={isForgot ? "Reset password" : "Sign in"}
          >
            {error ? (
              <div ref={errorRef} tabIndex={-1} className={`alert alert-error ${styles.formAlert}`} role="alert">
                <AlertCircle size={17} aria-hidden="true" />
                <div>
                  <strong>Couldn&apos;t sign you in</strong>
                  {error}
                </div>
              </div>
            ) : null}

            {notice ? (
              <div
                className={`alert ${notice.tone === "success" ? "alert-success" : "alert-info"} ${styles.formAlert}`}
                role="status"
              >
                {notice.tone === "success" ? (
                  <CheckCircle2 size={17} aria-hidden="true" />
                ) : (
                  <Info size={17} aria-hidden="true" />
                )}
                <div>{notice.text}</div>
              </div>
            ) : null}

            <div className="field">
              <label className="label" htmlFor="login-email">
                Email address
              </label>
              <div className="input-wrap has-icon">
                <Mail size={18} className="input-icon" aria-hidden="true" />
                <input
                  ref={emailRef}
                  id="login-email"
                  name="email"
                  type="email"
                  className="input"
                  placeholder="you@aietbustracking.app"
                  autoComplete="email"
                  inputMode="email"
                  autoCapitalize="none"
                  spellCheck={false}
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (fieldErrors.email) setFieldErrors((p) => ({ ...p, email: undefined }));
                  }}
                  aria-invalid={fieldErrors.email ? "true" : undefined}
                  aria-describedby={fieldErrors.email ? "login-email-error" : undefined}
                  disabled={submitting}
                  required
                />
              </div>
              {fieldErrors.email ? (
                <p id="login-email-error" className="error-text" role="alert">
                  <AlertCircle size={14} aria-hidden="true" />
                  {fieldErrors.email}
                </p>
              ) : null}
            </div>

            {!isForgot ? (
              <div className="field">
                <div className={styles.labelRow}>
                  <label className="label" htmlFor="login-password">
                    Password
                  </label>
                  <button type="button" className="link-btn" onClick={switchToForgot} disabled={submitting}>
                    Forgot password?
                  </button>
                </div>
                <div className="input-wrap has-icon has-trailing">
                  <Lock size={18} className="input-icon" aria-hidden="true" />
                  <input
                    ref={passwordRef}
                    id="login-password"
                    name="password"
                    type={showPassword ? "text" : "password"}
                    className="input"
                    placeholder="Enter your password"
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (fieldErrors.password) setFieldErrors((p) => ({ ...p, password: undefined }));
                    }}
                    aria-invalid={fieldErrors.password ? "true" : undefined}
                    aria-describedby={fieldErrors.password ? "login-password-error" : undefined}
                    disabled={submitting}
                    required
                  />
                  <button
                    type="button"
                    className="input-trailing"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    aria-pressed={showPassword}
                    title={showPassword ? "Hide password" : "Show password"}
                    disabled={submitting}
                  >
                    {showPassword ? (
                      <EyeOff size={19} aria-hidden="true" />
                    ) : (
                      <Eye size={19} aria-hidden="true" />
                    )}
                  </button>
                </div>
                {fieldErrors.password ? (
                  <p id="login-password-error" className="error-text" role="alert">
                    <AlertCircle size={14} aria-hidden="true" />
                    {fieldErrors.password}
                  </p>
                ) : null}
              </div>
            ) : null}

            <button
              ref={submitRef}
              type="submit"
              className="btn btn-primary btn-lg btn-block"
              disabled={submitting}
            >
              {submitting ? (
                <>
                  <span className="spinner" aria-hidden="true" />
                  {isForgot ? "Sending reset link…" : "Signing in…"}
                </>
              ) : (
                <>
                  {isForgot ? "Send reset link" : "Sign in"}
                  <ArrowRight size={18} aria-hidden="true" />
                </>
              )}
            </button>

            {isForgot ? (
              <button type="button" className="btn btn-ghost" onClick={switchToSignIn} disabled={submitting}>
                <ArrowLeft size={17} aria-hidden="true" />
                Back to sign in
              </button>
            ) : (
              <p className={styles.helper}>
                <ShieldCheck size={15} aria-hidden="true" />
                Accounts are created by the AIET transport office. Never share your password.
              </p>
            )}
          </form>

          {/* ── Demo accounts ─────────────────────────────────── */}
          <section className={styles.demoPanel} aria-labelledby="demo-title">
            <div className={styles.demoHead}>
              <h3 id="demo-title" className={styles.demoTitle}>
                <Sparkles size={16} strokeWidth={2.2} aria-hidden="true" />
                Explore the live demo
              </h3>
              <span className={styles.demoTag}>One tap fills the form</span>
            </div>

            <div className={styles.demoGrid}>
              {featured.map((acc) => {
                const { primary } = accountParts(acc);
                const isBus = acc.role === "bus";
                return (
                  <button
                    key={acc.email}
                    type="button"
                    className={styles.demoBtn}
                    onClick={() => handleFeaturedClick(acc)}
                    disabled={submitting}
                    title={`Fill ${acc.email}`}
                  >
                    <span
                      className={`${styles.demoBtnIcon} ${isBus ? styles.demoBtnIconBus : styles.demoBtnIconStudent}`}
                      aria-hidden="true"
                    >
                      {isBus ? <BusFront size={16} strokeWidth={2.2} /> : <GraduationCap size={16} strokeWidth={2.2} />}
                    </span>
                    <span className={styles.demoBtnText}>
                      <span className={styles.demoBtnTitle}>{primary}</span>
                      <span className={styles.demoBtnSub}>
                        {isBus ? "Driver account" : `Student · ${String(acc.bus_id || "").replace("bus-", "AIET-")}`}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>

            <div className={styles.demoAllRow}>
              <label className="sr-only" htmlFor="demo-all">
                Fill any of the 21 demo accounts
              </label>
              <select
                id="demo-all"
                className="input"
                defaultValue=""
                onChange={handleAllSelect}
                disabled={submitting}
                aria-label="Choose any demo account to fill the form"
              >
                <option value="" disabled>
                  All 21 demo accounts…
                </option>
                <optgroup label="Bus accounts (drivers)">
                  {demo.all
                    .filter((a) => a.role === "bus")
                    .map((a) => (
                      <option key={a.email} value={a.email}>
                        {a.label.replace(" • ", " — ")}
                      </option>
                    ))}
                </optgroup>
                <optgroup label="Student accounts">
                  {demo.all
                    .filter((a) => a.role === "student")
                    .map((a) => (
                      <option key={a.email} value={a.email}>
                        {a.label.replace(" • ", " — ")}
                      </option>
                    ))}
                </optgroup>
                <optgroup label="Transport admin">
                  <option value={demo.admin.email}>{demo.admin.full_name} — admin</option>
                </optgroup>
              </select>
            </div>

            <div className={styles.demoPwRow}>
              <span className={styles.demoPwLabel}>
                Demo password <code className={`mono ${styles.demoPw}`}>{DEMO_PASSWORD}</code>
              </span>
              <button
                type="button"
                className={`btn btn-ghost btn-sm ${styles.copyBtn}`}
                onClick={copyDemoPassword}
                aria-label="Copy demo password"
              >
                {copied ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
                {copied ? "Copied" : "Copy"}
              </button>
            </div>
          </section>

          <p className={styles.footNote}>
            Trouble signing in? Reach out to the AIET transport office at the campus.
          </p>
        </div>
      </main>
    </div>
  );
}
