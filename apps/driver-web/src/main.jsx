import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";

const PATH_BY_SCREEN = {
  login: "/login",
  verification: "/driver-profile",
  dashboard: "/dashboard",
  request: "/ride-request",
  pickup: "/pickup",
  pin: "/verify-pin",
  trip: "/trip",
  complete: "/trip-complete",
  earnings: "/earnings"
};
const SCREEN_BY_PATH = Object.fromEntries(
  Object.entries(PATH_BY_SCREEN).map(([screen, path]) => [path, screen])
);

function screenForPath(path) {
  return SCREEN_BY_PATH[path] || "login";
}

const INITIAL_DOCUMENTS = [
  { id: "licence", label: "Driving licence", file: "Uploaded" },
  { id: "registration", label: "Vehicle registration (RC)", file: "Uploaded" },
  { id: "insurance", label: "Insurance", file: "" },
  { id: "photo", label: "Profile photo", file: "" }
];

function MapIllustration({ navigation = false }) {
  return (
    <div className={`map-illustration ${navigation ? "map-navigation" : ""}`} aria-label="Map route preview">
      <svg viewBox="0 0 1000 760" preserveAspectRatio="xMidYMid slice" role="img">
        <rect width="1000" height="760" fill="#e9ece8" />
        <path d="M-30 515 C130 450 250 495 385 556 S650 645 1010 525" fill="none" stroke="#b8d7f0" strokeWidth="54" />
        <g fill="#cfe2c9">
          <path d="M40 95h170v120H40zM735 130h168v106H735zM570 440h220v105H570zM120 632h190v84H120z" />
        </g>
        <g fill="none" stroke="#fff" strokeWidth="18">
          <path d="M-20 130 1020 30M-20 290 1020 204M-20 410 1020 354M-20 615 1020 680" />
          <path d="M130-30 190 800M305-30 290 800M490-30 505 800M700-30 650 800M875-30 842 800" />
        </g>
        <path className="map-route" d="M190 570V385l315-66V173h210" />
        <circle cx="190" cy="570" r="20" fill="#c5f52d" stroke="#11141b" strokeWidth="8" />
        <circle cx="715" cy="173" r="17" fill="#11141b" stroke="#fff" strokeWidth="8" />
        {navigation && <circle cx="505" cy="319" r="19" fill="#c5f52d" stroke="#11141b" strokeWidth="8" />}
      </svg>
    </div>
  );
}

function App() {
  const [screen, setCurrentScreen] = useState(() => screenForPath(window.location.pathname));
  const [documents, setDocuments] = useState(INITIAL_DOCUMENTS);
  const [pin, setPin] = useState("");
  const [message, setMessage] = useState("");
  const [online, setOnline] = useState(false);
  const [sosOpen, setSosOpen] = useState(false);
  const canSubmit = documents.every((document) => document.file);

  function setScreen(nextScreen, replace = false) {
    const path = PATH_BY_SCREEN[nextScreen];
    if (path && window.location.pathname !== path) {
      window.history[replace ? "replaceState" : "pushState"]({}, "", path);
    }
    setCurrentScreen(nextScreen);
  }

  useEffect(() => {
    function syncScreenFromPath() {
      const nextScreen = screenForPath(window.location.pathname);
      setCurrentScreen(nextScreen);
      if (!SCREEN_BY_PATH[window.location.pathname]) {
        window.history.replaceState({}, "", PATH_BY_SCREEN.login);
      }
    }
    if (!SCREEN_BY_PATH[window.location.pathname]) {
      window.history.replaceState({}, "", PATH_BY_SCREEN.login);
    }
    window.addEventListener("popstate", syncScreenFromPath);
    return () => window.removeEventListener("popstate", syncScreenFromPath);
  }, []);

  function showMessage(text) {
    setMessage(text);
    window.clearTimeout(showMessage.timeout);
    showMessage.timeout = window.setTimeout(() => setMessage(""), 3200);
  }

  function updateDocument(id, file) {
    setDocuments((current) =>
      current.map((document) =>
        document.id === id ? { ...document, file: file?.name || "" } : document
      )
    );
  }

  function acceptPin(event) {
    event.preventDefault();
    if (pin !== "4827") {
      showMessage("That PIN doesn’t match. Please check with Aarav and try again.");
      return;
    }
    setScreen("trip");
  }

  function paymentReceived() {
    showMessage("Payment marked as received.");
    setScreen("earnings");
  }

  function screenContent() {
    switch (screen) {
      case "login":
        return (
          <main className="page login-page">
            <section className="login-card">
              <a className="brand login-brand" href={PATH_BY_SCREEN.login}>Ride<span>X</span> <small>Driver</small></a>
              <span className="login-mark" aria-hidden="true">R</span>
              <p className="eyebrow">WELCOME TO RIDEX</p>
              <h1>Drive with us</h1>
              <p className="muted">Sign in to manage your driver profile and start earning.</p>
              <form onSubmit={(event) => { event.preventDefault(); setScreen("verification"); }}>
                <label htmlFor="driver-phone">Mobile number</label>
                <div className="phone-input">
                  <span>+91</span>
                  <input id="driver-phone" type="tel" inputMode="numeric" placeholder="Enter your number" autoComplete="tel-national" required />
                </div>
                <button className="button button-primary" type="submit">Continue</button>
              </form>
              <p className="login-note">Demo sign-in · no OTP required</p>
            </section>
          </main>
        );

      case "verification":
        return (
          <main className="page verification-page">
            <header className="brand-header"><a className="brand" href="#" onClick={(event) => event.preventDefault()}>Ride<span>X</span> <small>Driver</small></a></header>
            <section className="verification-content">
              <p className="eyebrow">DRIVER ONBOARDING</p>
              <h1>Start earning with<br className="desktop-break" /> your vehicle</h1>
              <p className="muted intro">Upload these to get verified.</p>
              <div className="document-list">
                {documents.map((document) => (
                  <label className={`document-row ${document.file ? "document-uploaded" : ""}`} key={document.id}>
                    <span className="document-icon" aria-hidden="true">{document.file ? "✓" : "+"}</span>
                    <span className="document-name">{document.label}</span>
                    <span className="document-status">{document.file ? "Uploaded" : "Tap to upload"}</span>
                    <input
                      type="file"
                      accept="image/*,.pdf"
                      aria-label={`Upload ${document.label}`}
                      onChange={(event) => updateDocument(document.id, event.target.files?.[0])}
                    />
                  </label>
                ))}
              </div>
              <p className="upload-hint">JPG, PNG or PDF · Max 10 MB per file</p>
            </section>
            <div className="bottom-action">
              <button
                className="button button-primary"
                disabled={!canSubmit}
                onClick={() => {
                  setScreen("dashboard");
                  showMessage("Documents submitted. You’re ready to drive.");
                }}
              >
                Submit for verification
              </button>
              {!canSubmit && <p className="button-hint">Upload your insurance and profile photo to continue</p>}
            </div>
          </main>
        );

      case "dashboard":
        return (
          <main className="page dashboard-page">
            <div className="map-stage home-map">
              <MapIllustration />
              <div className="earnings-ribbon">
                <span>Today’s earnings</span><strong>₹640</strong>
              </div>
              <div className="map-label"><span className="live-dot" /> {online ? "You are online" : "You are offline"}</div>
            </div>
            <section className="dashboard-panel">
              <div className="panel-copy">
                <p className="eyebrow">{online ? "READY FOR YOUR NEXT RIDE" : "YOUR DRIVER DASHBOARD"}</p>
                <h1>{online ? "You’re online" : "You are offline"}</h1>
                <p className="muted">{online ? "You’re all set. Ride requests will appear here." : "Go online to get ride requests."}</p>
              </div>
              <button
                className="button button-primary"
                onClick={() => {
                  setOnline(true);
                  setScreen("request");
                }}
              >
                Go online
              </button>
              <div className="dashboard-stats">
                <span><strong>7</strong> trips</span>
                <span><strong>4.9</strong> rating</span>
                <button className="text-button" onClick={() => setScreen("earnings")}>See earnings <span aria-hidden="true">↗</span></button>
              </div>
            </section>
          </main>
        );

      case "request":
        return (
          <main className="page request-page">
            <div className="request-heading">
              <div><p className="eyebrow">RIDE REQUEST</p><h1>New request</h1></div>
              <div className="countdown" aria-label="12 seconds to respond">12<span>s</span></div>
            </div>
            <section className="fare-card">
              <p>Estimated fare <span>·</span> UPI</p>
              <strong>₹86</strong>
              <span className="fare-details">Auto <span>·</span> 6.7 km trip <span>·</span> about 19 min</span>
            </section>
            <section className="rider-card">
              <div className="route-point">
                <span className="route-marker pickup-marker" aria-hidden="true" />
                <div><p>Pickup <span>·</span> 1.2 km away</p><strong>Green Park, Sector 12</strong></div>
              </div>
              <div className="route-point">
                <span className="route-marker drop-marker" aria-hidden="true" />
                <div><p>Drop</p><strong>City Railway Station</strong></div>
              </div>
              <div className="rider-rating"><span className="avatar">A</span><strong>Aarav</strong><span>★ 4.8 rating</span></div>
            </section>
            <div className="request-actions">
              <button className="button button-lime" onClick={() => setScreen("pickup")}>Accept ride</button>
              <button className="button button-outline" onClick={() => { setOnline(false); setScreen("dashboard"); }}>Decline</button>
            </div>
          </main>
        );

      case "pickup":
        return (
          <main className="page map-page">
            <div className="map-stage route-map">
              <MapIllustration />
              <div className="turn-card"><span className="turn-arrow">↱</span><div><strong>In 200 m, turn right</strong><span>Market Road</span></div></div>
              <div className="map-controls"><button className="round-control" aria-label="Recenter map">⌖</button></div>
            </div>
            <section className="trip-panel">
              <p className="eyebrow">PICKUP · 3 MIN AWAY</p>
              <h1>Pick up Aarav</h1>
              <p className="muted address">Green Park, Sector 12</p>
              <div className="quick-actions">
                <button onClick={() => showMessage("Calling Aarav…")}>Call</button>
                <button onClick={() => showMessage("Chat with Aarav opened.")}>Chat</button>
                <button className="cancel-action" onClick={() => { setOnline(false); setScreen("dashboard"); showMessage("Ride cancelled."); }}>Cancel</button>
              </div>
              <button className="button button-primary" onClick={() => { setPin(""); setScreen("pin"); }}>I have arrived</button>
            </section>
          </main>
        );

      case "pin":
        return (
          <main className="page pin-page">
            <div className="pin-content">
              <p className="eyebrow">PICKUP CONFIRMATION</p>
              <div className="pin-icon" aria-hidden="true">••••</div>
              <h1>Enter rider PIN</h1>
              <p className="muted">Ask Aarav for the 4-digit PIN.</p>
              <form onSubmit={acceptPin}>
                <label className="sr-only" htmlFor="rider-pin">4-digit rider PIN</label>
                <input
                  id="rider-pin"
                  className="pin-input"
                  inputMode="numeric"
                  pattern="[0-9]{4}"
                  maxLength="4"
                  placeholder="0 0 0 0"
                  value={pin}
                  onChange={(event) => setPin(event.target.value.replace(/\D/g, "").slice(0, 4))}
                  autoComplete="one-time-code"
                  required
                />
                <p className="demo-pin">Demo PIN: <strong>4827</strong></p>
                <button className="button button-primary" disabled={pin.length !== 4}>Confirm pickup</button>
              </form>
            </div>
          </main>
        );

      case "trip":
        return (
          <main className="page map-page">
            <div className="map-stage route-map">
              <MapIllustration navigation />
              <div className="turn-card"><span className="turn-arrow">↑</span><div><strong>Go straight 1.4 km</strong><span>GT Road</span></div></div>
              <button className="sos-button" onClick={() => setSosOpen(true)}>SOS</button>
            </div>
            <section className="trip-panel drop-panel">
              <p className="eyebrow">DESTINATION · 2.6 KM LEFT</p>
              <h1>12 min to drop</h1>
              <p className="muted address">City Railway Station · 2.6 km left</p>
              <button className="button button-dark" onClick={() => setScreen("complete")}>End trip</button>
            </section>
            {sosOpen && (
              <div className="modal-backdrop" role="presentation" onClick={() => setSosOpen(false)}>
                <section className="sos-modal" role="dialog" aria-modal="true" aria-labelledby="sos-title" onClick={(event) => event.stopPropagation()}>
                  <span className="modal-alert">!</span>
                  <h2 id="sos-title">Emergency assistance</h2>
                  <p>This demo is not connected to emergency services. If you need help, call your local emergency number.</p>
                  <button className="button button-dark" onClick={() => setSosOpen(false)}>Close</button>
                </section>
              </div>
            )}
          </main>
        );

      case "complete":
        return (
          <main className="page completion-page">
            <div className="completion-heading">
              <span className="complete-check" aria-hidden="true">✓</span>
              <p className="eyebrow">RIDE FINISHED</p>
              <h1>Trip complete</h1>
            </div>
            <section className="collect-card">
              <span>Collect from rider</span>
              <strong>₹86</strong>
              <p><span className="payment-dot" /> UPI payment pending</p>
            </section>
            <section className="fare-breakdown">
              <div><span>Fare</span><strong>₹86</strong></div>
              <div><span>RideX fee and taxes</span><strong>− ₹14</strong></div>
              <div className="driver-earn"><strong>You earn</strong><strong>₹72</strong></div>
            </section>
            <div className="bottom-action completion-actions">
              <button className="button button-primary" onClick={paymentReceived}>Payment received</button>
              <button className="text-button report-button" onClick={() => showMessage("Payment issue report started. Support will follow up.")}>Report a payment problem</button>
            </div>
          </main>
        );

      case "earnings":
        return (
          <main className="page earnings-page">
            <header className="earnings-header">
              <p className="eyebrow">YOUR PERFORMANCE</p>
              <h1>Earnings</h1>
              <p className="muted">This week, Mon to Thu</p>
              <strong className="weekly-total">₹3,120</strong>
            </header>
            <section className="chart" aria-label="Daily earnings: Monday ₹720, Tuesday ₹810, Wednesday ₹878, Today ₹712">
              {[
                { day: "Mon", amount: "₹720", height: "74%" },
                { day: "Tue", amount: "₹810", height: "84%" },
                { day: "Wed", amount: "₹878", height: "94%" },
                { day: "Today", amount: "₹712", height: "72%" }
              ].map((item) => (
                <div className="chart-column" key={item.day}>
                  <strong>{item.amount}</strong>
                  <div className={`chart-bar ${item.day === "Today" ? "today-bar" : ""}`} style={{ height: item.height }} />
                  <span>{item.day}</span>
                </div>
              ))}
            </section>
            <section className="recent-trips">
              <h2>Today’s recent trips</h2>
              <div><span>Green Park to Station</span><strong>₹72</strong></div>
              <div><span>Model Town to Grand Mall</span><strong>₹94</strong></div>
              <div><span>Bus Stand to Sector 25</span><strong>₹81</strong></div>
            </section>
            <div className="bottom-action">
              <button className="button button-primary" onClick={() => { setOnline(false); setScreen("dashboard"); }}>Back to driving</button>
            </div>
          </main>
        );
      default:
        return null;
    }
  }

  return (
    <div className={`app-shell screen-${screen}`}>
      {screen !== "verification" && screen !== "login" && (
        <header className="app-header">
          <a className="brand" href={PATH_BY_SCREEN.dashboard} onClick={(event) => { event.preventDefault(); setScreen("dashboard"); }}>Ride<span>X</span> <small>Driver</small></a>
          <div className="header-right">
            {screen !== "request" && screen !== "pickup" && screen !== "pin" && screen !== "trip" && (
              <button className="header-link" onClick={() => setScreen("earnings")}>Earnings</button>
            )}
            <button className="driver-avatar" aria-label="Driver profile" onClick={() => screen === "dashboard" ? setScreen("verification") : showMessage("Driver profile")}>R</button>
          </div>
        </header>
      )}
      {screenContent()}
      {message && <div className="toast" role="status">{message}</div>}
    </div>
  );
}

createRoot(document.getElementById("root")).render(<App />);