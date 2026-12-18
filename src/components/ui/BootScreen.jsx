export default function BootScreen({ label = "Loading…" }) {
  return (
    <div className="boot-screen" role="status" aria-live="polite">
      <div className="boot-card">
        <span className="spinner spinner-dark" aria-hidden="true" />
        <span>{label}</span>
      </div>
    </div>
  );
}
