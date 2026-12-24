import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { sendOtp, verifyOtp } from "./services/authService.js";
import {
  getDriverProfile,
  updateDriverAvailability,
  updateDriverLocation,
  updateDriverProfile
} from "./services/driverService.js";
import "./styles.css";

const SESSION_KEY = "ridex.session";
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
  { id: "licence", apiKey: "drivingLicense", label: "Driving licence", file: "" },
  { id: "registration", apiKey: "vehicleRegistration", label: "Vehicle registration (RC)", file: "" },
  { id: "insurance", apiKey: "insurance", label: "Insurance", file: "" },
  { id: "photo", apiKey: "profilePhoto", label: "Profile photo", file: "" }
];

function readSession() {
  try {
    const stored = JSON.parse(localStorage.getItem(SESSION_KEY) || "null");
    return stored?.token ? stored : null;
  } catch {
    localStorage.removeItem(SESSION_KEY);
    return null;
  }
}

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
  const [session, setSession] = useState(readSession);
  const [driverProfile, setDriverProfile] = useState(null);
  const [vehicleForm, setVehicleForm] = useState({ type: "", make: "", model: "", color: "", registrationNumber: "" });
  const [loginStep, setLoginStep] = useState("phone");
  const [phoneInput, setPhoneInput] = useState("");
  const [otpInput, setOtpInput] = useState("");
  const [demoOtp, setDemoOtp] = useState("");
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState("");
  const [pin, setPin] = useState("");
  const [message, setMessage] = useState("");
  const [online, setOnline] = useState(false);
  const [sosOpen, setSosOpen] = useState(false);
  const token = session?.token;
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

  useEffect(() => {
    if (!token) {
      if (screen !== "login") setScreen("login", true);
      return undefined;
    }

    let active = true;
    getDriverProfile(token)
      .then(({ driver }) => {
        if (!active) return;
        setDriverProfile(driver);
        setOnline(driver.isAvailable);
        setDocuments(INITIAL_DOCUMENTS.map((document) => ({
          ...document,
          file: driver.documents?.[document.apiKey] || ""
        })));
        setVehicleForm({
          type: driver.vehicle?.type || "",
          make: driver.vehicle?.make || "",
          model: driver.vehicle?.model || "",
          color: driver.vehicle?.color || "",
          registrationNumber: driver.vehicle?.registrationNumber || ""
        });
        if (window.location.pathname === PATH_BY_SCREEN.login) {
          setScreen("dashboard", true);
        }
      })
      .catch((error) => {
        if (!active) return;
        if (error.status === 401) {
          localStorage.removeItem(SESSION_KEY);
          setSession(null);
        } else {
          showMessage(error.message);
        }
      });

    return () => { active = false; };
  }, [token]);

  useEffect(() => {
    if (!token || !online || !navigator.geolocation) return undefined;

    const watchId = navigator.geolocation.watchPosition(
      ({ coords }) => {
        updateDriverLocation(token, { latitude: coords.latitude, longitude: coords.longitude })
          .catch((error) => showMessage(`Live location update failed: ${error.message}`));
      },
      (error) => showMessage(`Could not read your location: ${error.message}`),
      { enableHighAccuracy: true, maximumAge: 10000 }
    );
    return () => navigator.geolocation.clearWatch(watchId);
  }, [token, online]);

  function showMessage(text) {
    setMessage(text);
    window.clearTimeout(showMessage.timeout);
    showMessage.timeout = window.setTimeout(() => setMessage(""), 3200);
  }

  function updateDocument(id, file) {
    if (file && file.size > 10 * 1024 * 1024) {
      showMessage("Each document must be smaller than 10 MB.");
      return;
    }
    setDocuments((current) =>
      current.map((document) =>
        document.id === id ? { ...document, file: file?.name || "" } : document
      )
    );
  }

  async function requestLoginCode(event) {
    event.preventDefault();
    if (!/^\d{10}$/.test(phoneInput)) {
      setAuthError("Enter a valid 10-digit mobile number.");
      return;
    }

    setAuthBusy(true);
    setAuthError("");
    try {
      const result = await sendOtp(`+91${phoneInput}`);
      setDemoOtp(result.otp || "");
      setLoginStep("otp");
    } catch (error) {
      setAuthError(error.message);
    } finally {
      setAuthBusy(false);
    }
  }

  async function submitLoginCode(event) {
    event.preventDefault();
    if (!/^\d{6}$/.test(otpInput)) {
      setAuthError("Enter the 6-digit code.");
      return;
    }

    setAuthBusy(true);
    setAuthError("");
    try {
      const result = await verifyOtp(`+91${phoneInput}`, otpInput);
      const nextSession = { token: result.token, user: result.user };
      localStorage.setItem(SESSION_KEY, JSON.stringify(nextSession));
      setSession(nextSession);
      setScreen("verification");
      setLoginStep("phone");
      setOtpInput("");
      setDemoOtp("");
    } catch (error) {
      setAuthError(error.message);
    } finally {
      setAuthBusy(false);
    }
  }

  async function changeAvailability(isAvailable) {
    if (!token) return false;
    try {
      const { driver } = await updateDriverAvailability(token, isAvailable);
      setOnline(driver.isAvailable);
      return true;
    } catch (error) {
      showMessage(error.message);
      return false;
    }
  }

  async function submitDriverProfile() {
    if (!token) return;
    const changes = {
      documents: Object.fromEntries(documents.map((document) => [document.apiKey, document.file]))
    };
    if (driverProfile?.firstName) changes.firstName = driverProfile.firstName;
    if (driverProfile?.lastName) changes.lastName = driverProfile.lastName;
    const vehicle = Object.fromEntries(
      Object.entries(vehicleForm).filter(([, value]) => value.trim())
    );
    if (Object.keys(vehicle).length) changes.vehicle = vehicle;

    try {
      const { driver } = await updateDriverProfile(token, changes);
      setDriverProfile(driver);
      setScreen("dashboard");
      showMessage("Documents and vehicle details saved.");
    } catch (error) {
      showMessage(error.message);
    }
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
              {loginStep === "phone" ? (
                <>
                  <h1>Drive with us</h1>
                  <p className="muted">Enter your mobile number to receive a verification code.</p>
                  <form onSubmit={requestLoginCode}>
                    <label htmlFor="driver-phone">Mobile number</label>
                    <div className="phone-input">
                      <span>+91</span>
                      <input id="driver-phone" type="tel" inputMode="numeric" pattern="[0-9]{10}" maxLength="10" placeholder="Enter your number" autoComplete="tel-national" value={phoneInput} onChange={(event) => setPhoneInput(event.target.value.replace(/\D/g, "").slice(0, 10))} required />
                    </div>
                    <button className="button button-primary" type="submit" disabled={authBusy}>{authBusy ? "Sending code…" : "Continue"}</button>
                  </form>
                </>
              ) : (
                <>
                  <h1>Check your phone</h1>
                  <p className="muted">Enter the 6-digit code sent to +91 {phoneInput}.</p>
                  <form onSubmit={submitLoginCode}>
                    <label htmlFor="driver-otp">Verification code</label>
                    <div className="phone-input">
                      <input id="driver-otp" type="text" inputMode="numeric" pattern="[0-9]{6}" maxLength="6" placeholder="6-digit code" autoComplete="one-time-code" value={otpInput} onChange={(event) => setOtpInput(event.target.value.replace(/\D/g, "").slice(0, 6))} required />
                    </div>
                    {demoOtp && <p className="demo-pin">Demo OTP: <strong>{demoOtp}</strong></p>}
                    <button className="button button-primary" type="submit" disabled={authBusy}>{authBusy ? "Verifying…" : "Verify and continue"}</button>
                    <button className="text-button login-back" type="button" onClick={() => { setLoginStep("phone"); setOtpInput(""); setAuthError(""); }}>Change number</button>
                  </form>
                </>
              )}
              {authError && <p className="form-error" role="alert">{authError}</p>}
              <p className="login-note">Your account is secured with a one-time code.</p>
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
              <div className="profile-fields">
                <h2>Driver profile</h2>
                <div className="profile-name-fields">
                  <label>First name<input value={driverProfile?.firstName || ""} onChange={(event) => setDriverProfile((current) => ({ ...current, firstName: event.target.value }))} /></label>
                  <label>Last name<input value={driverProfile?.lastName || ""} onChange={(event) => setDriverProfile((current) => ({ ...current, lastName: event.target.value }))} /></label>
                </div>
                <h2>Vehicle details</h2>
                <div className="vehicle-fields">
                  <label>Vehicle type<input placeholder="Auto" value={vehicleForm.type} onChange={(event) => setVehicleForm((current) => ({ ...current, type: event.target.value }))} /></label>
                  <label>Make<input placeholder="Manufacturer" value={vehicleForm.make} onChange={(event) => setVehicleForm((current) => ({ ...current, make: event.target.value }))} /></label>
                  <label>Model<input placeholder="Model" value={vehicleForm.model} onChange={(event) => setVehicleForm((current) => ({ ...current, model: event.target.value }))} /></label>
                  <label>Color<input placeholder="Color" value={vehicleForm.color} onChange={(event) => setVehicleForm((current) => ({ ...current, color: event.target.value }))} /></label>
                  <label className="registration-field">Registration number<input placeholder="Vehicle registration" value={vehicleForm.registrationNumber} onChange={(event) => setVehicleForm((current) => ({ ...current, registrationNumber: event.target.value }))} /></label>
                </div>
              </div>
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
              <p className="upload-hint">JPG, PNG or PDF · Max 10 MB per file. This demo saves file names; document storage is not configured.</p>
            </section>
            <div className="bottom-action">
              <button
                className="button button-primary"
                disabled={!canSubmit}
                onClick={submitDriverProfile}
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
                onClick={async () => {
                  if (await changeAvailability(true)) setScreen("request");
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
              <button className="button button-outline" onClick={async () => {
                if (await changeAvailability(false)) setScreen("dashboard");
              }}>Decline</button>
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
                <button className="cancel-action" onClick={async () => {
                  if (await changeAvailability(false)) {
                    setScreen("dashboard");
                    showMessage("Ride cancelled.");
                  }
                }}>Cancel</button>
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
              <button className="button button-primary" onClick={async () => {
                if (await changeAvailability(false)) setScreen("dashboard");
              }}>Back to driving</button>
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