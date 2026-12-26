import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { LazyRideMap as RideMap } from "../../../shared/maps/LazyRideMap.jsx";
import { sendOtp, verifyOtp } from "./services/authService.js";
import {
  getDriverProfile,
  updateDriverAvailability,
  updateDriverLocation,
  updateDriverProfile
} from "./services/driverService.js";
import { acceptRide, getRideHistory, getRideId, getRideStatus, updateRideStatus } from "./services/rideService.js";
import { connectRideSocket } from "./services/rideSocket.js";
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

function formatFare(fare) {
  return new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 }).format(fare);
}

function rideRoute(ride) {
  return `${ride.pickup?.address || "Pickup unavailable"} → ${ride.dropoff?.address || "Drop-off unavailable"}`;
}

function rideDate(ride) {
  const value = ride.completedAt || ride.createdAt;
  if (!value) return "Date unavailable";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Date unavailable" : date.toLocaleString();
}

function screenForPath(path) {
  return SCREEN_BY_PATH[path] || "login";
}

function AppHeader({ screen, online, signedIn, onNavigate }) {
  const items = signedIn
    ? [
        ["dashboard", "Dashboard"],
        ["earnings", "Earnings"],
        ["verification", "Profile"]
      ]
    : [["login", "Sign in"]];

  return (
    <header className="app-header">
      <a
        className="brand"
        href={signedIn ? PATH_BY_SCREEN.dashboard : PATH_BY_SCREEN.login}
        onClick={(event) => {
          event.preventDefault();
          onNavigate(signedIn ? "dashboard" : "login");
        }}
      >
        Ride<span>X</span> <small>Driver</small>
      </a>
      <nav className="header-nav" aria-label="Driver navigation">
        {items.map(([key, label]) => (
          <button
            aria-current={screen === key ? "page" : undefined}
            className={screen === key ? "header-nav-link header-nav-link-active" : "header-nav-link"}
            key={key}
            onClick={() => onNavigate(key)}
          >
            {label}
          </button>
        ))}
      </nav>
      <span className={`header-status ${signedIn ? (online ? "header-status-online" : "") : ""}`}>
        <span aria-hidden="true" />
        {signedIn ? (online ? "Online" : "Driver account") : "Driver portal"}
      </span>
    </header>
  );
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

function GoogleMapsNavigation({ destination, children }) {
  const latitude = Number(destination?.latitude);
  const longitude = Number(destination?.longitude);
  const target = Number.isFinite(latitude) && Number.isFinite(longitude)
    ? `${latitude},${longitude}`
    : typeof destination === "string" ? destination : destination?.address;
  if (!target) return null;

  return (
    <a
      className="button button-outline map-navigation-link"
      href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(target)}&travelmode=driving`}
      target="_blank"
      rel="noreferrer"
    >
      {children}
    </a>
  );
}

function App() {
  const [screen, setCurrentScreen] = useState(() => screenForPath(window.location.pathname));
  const [documents, setDocuments] = useState(INITIAL_DOCUMENTS);
  const [session, setSession] = useState(readSession);
  const [driverProfile, setDriverProfile] = useState(null);
  const [currentRide, setCurrentRide] = useState(null);
  const [rideHistory, setRideHistory] = useState([]);
  const [rideHistoryLoading, setRideHistoryLoading] = useState(false);
  const [rideHistoryError, setRideHistoryError] = useState("");
  const [rideHistoryRefresh, setRideHistoryRefresh] = useState(0);
  const [routeOrigin, setRouteOrigin] = useState(null);
  const [vehicleForm, setVehicleForm] = useState({ type: "", make: "", model: "", color: "", registrationNumber: "" });
  const [loginStep, setLoginStep] = useState("phone");
  const [phoneInput, setPhoneInput] = useState("");
  const [otpInput, setOtpInput] = useState("");
  const [demoOtp, setDemoOtp] = useState("");
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState("");
  const [profileLoading, setProfileLoading] = useState(() => Boolean(session?.token));
  const [pin, setPin] = useState("");
  const [message, setMessage] = useState("");
  const [online, setOnline] = useState(false);
  const [available, setAvailable] = useState(false);
  const [availabilityBusy, setAvailabilityBusy] = useState(false);
  const [currentLocation, setCurrentLocation] = useState(null);
  const [rideBusy, setRideBusy] = useState(false);
  const [sosOpen, setSosOpen] = useState(false);
  const socketRef = useRef(null);
  const rideRef = useRef(currentRide);
  const currentLocationRef = useRef(currentLocation);
  const availabilityRef = useRef(available);
  const onlineRef = useRef(online);
  const availabilityRequestRef = useRef(false);
  const token = session?.token;
  const canSubmit = documents.every((document) => document.file);
  rideRef.current = currentRide;
  currentLocationRef.current = currentLocation;
  availabilityRef.current = available;
  onlineRef.current = online;

  useEffect(() => {
    if (!getRideId(currentRide)) {
      if (routeOrigin) setRouteOrigin(null);
      return;
    }
    if (!routeOrigin && currentLocation) setRouteOrigin(currentLocation);
  }, [currentRide, currentLocation, routeOrigin]);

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
      setProfileLoading(false);
      if (screen !== "login") setScreen("login", true);
      return undefined;
    }

    let active = true;
    setProfileLoading(true);
    getDriverProfile(token)
      .then(({ driver }) => {
        if (!active) return;
        setDriverProfile(driver);
        setOnline(typeof driver.isOnline === "boolean" ? driver.isOnline : driver.isAvailable);
        setAvailable(driver.isAvailable);
        if (Number.isFinite(driver.location?.latitude) && Number.isFinite(driver.location?.longitude)) {
          setCurrentLocation({
            latitude: driver.location.latitude,
            longitude: driver.location.longitude
          });
        }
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
      })
      .finally(() => {
        if (active) setProfileLoading(false);
      });

    return () => { active = false; };
  }, [token]);

  useEffect(() => {
    if (!token) {
      setRideHistory([]);
      setRideHistoryLoading(false);
      setRideHistoryError("");
      return undefined;
    }

    let active = true;
    setRideHistory([]);
    setRideHistoryLoading(true);
    setRideHistoryError("");
    getRideHistory(token)
      .then((response) => {
        if (!Array.isArray(response?.rides)) {
          throw new Error("Ride history API returned an invalid response.");
        }
        if (active) setRideHistory(response.rides);
      })
      .catch((error) => {
        if (active) setRideHistoryError(error.message);
      })
      .finally(() => {
        if (active) setRideHistoryLoading(false);
      });
    return () => { active = false; };
  }, [token, rideHistoryRefresh]);

  useEffect(() => {
    if (!token || !online || !navigator.geolocation) return undefined;

    const watchId = navigator.geolocation.watchPosition(
      ({ coords }) => {
        setCurrentLocation({ latitude: coords.latitude, longitude: coords.longitude });
        const ride = rideRef.current;
        const rideId = getRideId(ride);
        const rideStatus = getRideStatus(ride);
        const rideIsActive = rideId && ["accepted", "arrived", "in_progress"].includes(rideStatus);
        if (rideIsActive) {
          socketRef.current?.emit("driver:location:update", {
            rideId,
            latitude: coords.latitude,
            longitude: coords.longitude
          });
        } else {
          updateDriverLocation(token, { latitude: coords.latitude, longitude: coords.longitude })
            .catch((error) => showMessage(`Live location update failed: ${error.message}`));
        }
      },
      (error) => showMessage(`Could not read your location: ${error.message}`),
      { enableHighAccuracy: true, maximumAge: 10000 }
    );
    return () => navigator.geolocation.clearWatch(watchId);
  }, [token, online]);

  useEffect(() => {
    if (!token) return undefined;

    const socket = connectRideSocket(token);
    socketRef.current = socket;
    const announceAvailability = () => socket.emit("driver:availability:update", {
      isAvailable: availabilityRef.current
    });
    const matchesCurrentRide = (event) => {
      const eventRideId = getRideId(event);
      return !eventRideId || eventRideId === getRideId(rideRef.current);
    };
    const handleNewRide = (event) => {
      const incomingRide = event?.ride || event?.data?.ride || event?.data || event;
      if (!availabilityRef.current || !getRideId(incomingRide) || rideRef.current) return;
      rideRef.current = incomingRide;
      setCurrentRide(incomingRide);
      setScreen("request");
      showMessage("A new ride request is ready.");
    };
    const handleRideAccepted = (event) => {
      if (!rideRef.current || !matchesCurrentRide(event)) return;
      const updatedRide = event?.ride || event?.data?.ride || event?.data || event;
      setAvailable(false);
      setCurrentRide((ride) => ({ ...ride, ...updatedRide, status: getRideStatus(event) || "accepted" }));
      setRouteOrigin(currentLocationRef.current);
      setScreen("pickup");
    };
    const handleRideStatus = (event) => {
      if (!rideRef.current || !matchesCurrentRide(event)) return;
      const status = getRideStatus(event);
      const updatedRide = event?.ride || event?.data?.ride || event?.data || event;
      if (updatedRide && typeof updatedRide === "object") {
        setCurrentRide((ride) => ({ ...ride, ...updatedRide, status: status || ride?.status }));
      }
      if (status === "accepted") {
        rideRef.current = null;
        setCurrentRide(null);
        setRouteOrigin(null);
        setAvailable(onlineRef.current);
        setScreen("dashboard");
        showMessage("Another driver accepted this ride.");
      }
      if (status === "in_progress") {
        setRouteOrigin(currentLocationRef.current);
        setScreen("trip");
      }
      if (status === "completed") setScreen("complete");
      if (status === "cancelled" || status === "expired") {
        rideRef.current = null;
        setCurrentRide(null);
        setRouteOrigin(null);
        setAvailable(onlineRef.current);
        setScreen("dashboard");
        showMessage(status === "expired" ? "This ride request expired." : "The ride was cancelled.");
      }
    };
    const handleRideEnded = (message) => (event) => {
      if (!rideRef.current || !matchesCurrentRide(event)) return;
      rideRef.current = null;
      setCurrentRide(null);
      setRouteOrigin(null);
      setScreen("dashboard");
      showMessage(message);
    };

    socket.on("ride:new", handleNewRide);
    socket.on("ride:accepted", handleRideAccepted);
    socket.on("ride:status", handleRideStatus);
    const handleRideCancelled = handleRideEnded("The ride was cancelled.");
    const handleRideExpired = handleRideEnded("This ride request expired.");
    socket.on("ride:cancelled", handleRideCancelled);
    socket.on("ride:expired", handleRideExpired);
    socket.on("connect", announceAvailability);
    if (socket.connected) announceAvailability();

    return () => {
      socket.off("ride:new", handleNewRide);
      socket.off("ride:accepted", handleRideAccepted);
      socket.off("ride:status", handleRideStatus);
      socket.off("ride:cancelled", handleRideCancelled);
      socket.off("ride:expired", handleRideExpired);
      socket.off("connect", announceAvailability);
      socket.disconnect();
      if (socketRef.current === socket) socketRef.current = null;
    };
  }, [token]);

  useEffect(() => {
    if (token && socketRef.current?.connected) {
      socketRef.current.emit("driver:availability:update", { isAvailable: available });
    }
  }, [token, available]);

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

  async function changeAvailability(targetOnline) {
    if (!token || availabilityRequestRef.current) return false;
    availabilityRequestRef.current = true;
    setAvailabilityBusy(true);
    try {
      const { driver } = await updateDriverAvailability(token, targetOnline);
      if (typeof driver?.isAvailable !== "boolean") {
        throw new Error("Driver service returned an invalid availability status.");
      }
      const confirmedOnline = typeof driver.isOnline === "boolean" ? driver.isOnline : targetOnline;
      setOnline(confirmedOnline);
      setAvailable(driver.isAvailable);
      if (confirmedOnline !== targetOnline) {
        showMessage(targetOnline
          ? "The driver service did not confirm that you went online."
          : "The driver service did not confirm that you went offline.");
        return false;
      }
      return true;
    } catch (error) {
      showMessage(error.message);
      return false;
    } finally {
      availabilityRequestRef.current = false;
      setAvailabilityBusy(false);
    }
  }

  async function acceptCurrentRide() {
    const rideId = getRideId(currentRide);
    if (!token || !rideId || rideBusy) return;

    setRideBusy(true);
    try {
      const result = await acceptRide(token, rideId);
      const acceptedRide = result?.ride || result?.data?.ride || result?.data || result || {};
      setAvailable(false);
      setCurrentRide((ride) => ({ ...ride, ...acceptedRide, status: getRideStatus(result) || "accepted" }));
      setRouteOrigin(currentLocationRef.current);
      setScreen("pickup");
      showMessage("Ride accepted. Head to the pickup.");
    } catch (error) {
      showMessage(error.message);
    } finally {
      setRideBusy(false);
    }
  }

  async function advanceRide(status, nextScreen) {
    const rideId = getRideId(currentRide);
    if (!token || !rideId || rideBusy) return false;

    setRideBusy(true);
    try {
      await updateRideStatus(token, rideId, status);
      setCurrentRide((ride) => ({ ...ride, status }));
      if (status === "in_progress") setRouteOrigin(currentLocationRef.current);
      setScreen(nextScreen);
      return true;
    } catch (error) {
      showMessage(error.message);
      return false;
    } finally {
      setRideBusy(false);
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

  async function acceptPin(event) {
    event.preventDefault();
    const expectedPin = currentRide?.pickupPin || currentRide?.pin;
    if (expectedPin && pin !== String(expectedPin)) {
      showMessage("That PIN doesn’t match. Please check with the rider and try again.");
      return;
    }
    await advanceRide("in_progress", "trip");
  }

  function paymentReceived() {
    const fare = Number(rideRef.current?.estimatedFare ?? rideRef.current?.fare ?? 0);
    showMessage(`₹${formatFare(fare)} cash collection marked received.`);
    setRideHistoryRefresh((value) => value + 1);
    rideRef.current = null;
    setCurrentRide(null);
    setRouteOrigin(null);
    setScreen("earnings");
    getDriverProfile(token)
      .then(({ driver }) => {
        setOnline(typeof driver.isOnline === "boolean" ? driver.isOnline : driver.isAvailable);
        setAvailable(driver.isAvailable);
      })
      .catch((error) => showMessage(`Driver status refresh failed: ${error.message}`));
  }

  function screenContent() {
    const ride = currentRide?.ride || currentRide || {};
    const pickupAddress = ride.pickup?.address || ride.pickupAddress || ride.pickupLocation?.address || ride.pickupLocation || ride.pickup || "Pickup location";
    const destinationAddress = ride.destination?.address || ride.destinationAddress || ride.dropoff?.address || ride.dropoffLocation?.address || ride.dropoffLocation || ride.destination || "Destination";
    const riderName = String(ride.rider?.name || ride.user?.name || ride.riderName || "Rider");
    const fare = ride.fare ?? ride.estimatedFare;
    const distanceKm = ride.distanceKm;
    const completedRides = rideHistory.filter((item) => item.status === "completed");
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const todayRides = completedRides.filter((item) => {
      const completedAt = new Date(item.completedAt);
      return Number.isFinite(completedAt.getTime()) && completedAt >= todayStart;
    });
    const todayEarnings = todayRides.reduce((total, item) =>
      total + (Number.isFinite(item.estimatedFare) ? item.estimatedFare : 0), 0);
    const completedFareTotal = completedRides.reduce((total, item) =>
      total + (Number.isFinite(item.estimatedFare) ? item.estimatedFare : 0), 0);
    switch (screen) {
      case "login":
        return (
          <main className="page login-page">
            <section className="login-card">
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
              <RideMap className="driver-dashboard-map" currentLocation={currentLocation} />
              <div className="earnings-ribbon">
                <span>Today’s completed fares</span>
                <strong>{rideHistoryLoading ? "—" : rideHistoryError ? "Unavailable" : `₹${formatFare(todayEarnings)}`}</strong>
              </div>
              <div className="map-label"><span className="live-dot" /> {online ? available ? "You are online" : "Online · on a ride" : "You are offline"}</div>
            </div>
            <section className="dashboard-panel">
              <div className="panel-copy">
                <p className="eyebrow">{online ? available ? "READY FOR YOUR NEXT RIDE" : "ON AN ACTIVE RIDE" : "YOUR DRIVER DASHBOARD"}</p>
                <h1>{online ? "You’re online" : "You are offline"}</h1>
                <p className="muted">
                  {online
                    ? available
                      ? "You’re online. New ride requests will appear here."
                      : "You’re online. Ride requests will resume after your active ride ends."
                    : "Go online to get ride requests."}
                </p>
              </div>
              <button
                className="button button-primary"
                disabled={profileLoading || availabilityBusy}
                onClick={async () => {
                  const targetOnline = !online;
                  if (await changeAvailability(targetOnline)) {
                    showMessage(targetOnline
                      ? available
                        ? "You’re online and ready for ride requests."
                        : "You’re online. Ride requests will resume after your active ride ends."
                      : "You’re offline.");
                  }
                }}
              >
                {online ? "Go offline" : "Go online"}
              </button>
              {rideHistoryError && <p className="form-error" role="alert">Ride history unavailable: {rideHistoryError}</p>}
              <div className="dashboard-stats">
                <span><strong>{rideHistoryLoading ? "—" : completedRides.length}</strong> completed trips</span>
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
            </div>
            <section className="fare-card">
              <p>Estimated fare{ride.paymentMethod ? ` · ${ride.paymentMethod.toUpperCase()}` : ""}</p>
              <strong>{fare == null ? "Fare pending" : `₹${formatFare(fare)}`}</strong>
              <span className="fare-details">
                {ride.rideType || ride.vehicleType || "Ride"} request
                {typeof ride.distanceKm === "number" ? ` · ${ride.distanceKm.toFixed(2)} km × ₹4/km` : ""}
              </span>
            </section>
            <section className="rider-card">
              <div className="route-point">
                <span className="route-marker pickup-marker" aria-hidden="true" />
                <div><p>Pickup</p><strong>{typeof pickupAddress === "string" ? pickupAddress : JSON.stringify(pickupAddress)}</strong></div>
              </div>
              <div className="route-point">
                <span className="route-marker drop-marker" aria-hidden="true" />
                <div><p>Drop</p><strong>{typeof destinationAddress === "string" ? destinationAddress : JSON.stringify(destinationAddress)}</strong></div>
              </div>
              <div className="rider-rating"><span className="avatar">{riderName.slice(0, 1).toUpperCase()}</span><strong>{riderName}</strong></div>
            </section>
            <div className="request-actions">
              <button className="button button-lime" onClick={acceptCurrentRide} disabled={rideBusy}>{rideBusy ? "Accepting…" : "Accept ride"}</button>
              <button className="button button-outline" onClick={async () => {
                if (await changeAvailability(false)) {
                  rideRef.current = null;
                  setCurrentRide(null);
                  setScreen("dashboard");
                }
              }}>Decline</button>
            </div>
          </main>
        );

      case "pickup":
        return (
          <main className="page map-page">
            <div className="map-stage route-map">
              <RideMap
                className="driver-route-map"
                pickup={ride.pickup}
                destination={ride.dropoff}
                driverLocation={currentLocation}
                routeFrom={routeOrigin || currentLocation}
                routeTo={ride.pickup}
              />
            </div>
            <section className="trip-panel">
              <p className="eyebrow">PICKUP</p>
              <h1>Pick up {riderName}</h1>
              <p className="muted address">{typeof pickupAddress === "string" ? pickupAddress : JSON.stringify(pickupAddress)}</p>
              <GoogleMapsNavigation destination={ride.pickup || { address: pickupAddress }}>Navigate to pickup</GoogleMapsNavigation>
              <div className="quick-actions">
                <button onClick={() => showMessage(`Calling ${riderName}…`)}>Call</button>
                <button onClick={() => showMessage(`Chat with ${riderName} opened.`)}>Chat</button>
                <button className="cancel-action" onClick={async () => {
                  if (await changeAvailability(false)) {
                    rideRef.current = null;
                    setCurrentRide(null);
                    setScreen("dashboard");
                    showMessage("Ride cancelled.");
                  }
                }}>Cancel</button>
              </div>
              <button className="button button-primary" disabled={rideBusy} onClick={async () => {
                if (await advanceRide("arrived", "pin")) setPin("");
              }}>{rideBusy ? "Updating…" : "I have arrived"}</button>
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
              <p className="muted">Ask {riderName} for the 4-digit PIN.</p>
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
                <button className="button button-primary" disabled={pin.length !== 4}>Confirm pickup</button>
              </form>
            </div>
          </main>
        );

      case "trip":
        return (
          <main className="page map-page">
            <div className="map-stage route-map">
              <RideMap
                className="driver-route-map"
                pickup={ride.pickup}
                destination={ride.dropoff}
                driverLocation={currentLocation}
                routeFrom={routeOrigin || currentLocation}
                routeTo={ride.dropoff}
              />
              <button className="sos-button" onClick={() => setSosOpen(true)}>SOS</button>
            </div>
            <section className="trip-panel drop-panel">
              <p className="eyebrow">DESTINATION</p>
              <h1>Continue to drop-off</h1>
              <p className="muted address">{typeof destinationAddress === "string" ? destinationAddress : JSON.stringify(destinationAddress)}</p>
              <GoogleMapsNavigation destination={ride.dropoff || { address: destinationAddress }}>Navigate to drop-off</GoogleMapsNavigation>
              <button className="button button-dark" disabled={rideBusy} onClick={() => advanceRide("completed", "complete")}>{rideBusy ? "Updating…" : "End trip"}</button>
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
              <span>Collect cash from {riderName}</span>
              <strong>₹{fare == null ? "—" : formatFare(fare)}</strong>
              <p><span className="payment-dot" /> Cash payment · ₹4/km{typeof distanceKm === "number" ? ` · ${distanceKm.toFixed(2)} km` : ""}</p>
            </section>
            <section className="fare-breakdown">
              <div><span>Distance fare</span><strong>{typeof distanceKm === "number" ? `${distanceKm.toFixed(2)} km × ₹4` : "—"}</strong></div>
              <div className="driver-earn"><strong>Cash to collect</strong><strong>₹{fare == null ? "—" : formatFare(fare)}</strong></div>
            </section>
            <div className="bottom-action completion-actions">
              <button className="button button-primary" onClick={paymentReceived}>Cash collected</button>
              <button className="text-button report-button" onClick={() => showMessage("Cash collection issue report started. Support will follow up.")}>Report a collection problem</button>
            </div>
          </main>
        );

      case "earnings":
        return (
          <main className="page earnings-page">
            <header className="earnings-header">
              <p className="eyebrow">COMPLETED RIDE FARES</p>
              <h1>Earnings</h1>
              <p className="muted">Calculated from completed rides returned by the API</p>
              <strong className="weekly-total">
                {rideHistoryLoading ? "—" : rideHistoryError ? "Unavailable" : `₹${formatFare(completedFareTotal)}`}
              </strong>
            </header>
            {rideHistoryError && <p className="form-error" role="alert">Ride history unavailable: {rideHistoryError}</p>}
            <section className="recent-trips">
              <h2>Completed rides</h2>
              {!rideHistoryLoading && !rideHistoryError && completedRides.length === 0 && <p>No completed rides were returned by the API.</p>}
              {completedRides.map((item) => (
                <div key={item._id || item.id}>
                  <span>{rideRoute(item)} · {rideDate(item)}</span>
                  <strong>{Number.isFinite(item.estimatedFare) ? `₹${formatFare(item.estimatedFare)}` : "Fare unavailable"}</strong>
                </div>
              ))}
            </section>
            <div className="bottom-action">
              <button className="button button-primary" onClick={() => setScreen("dashboard")}>Back to driving</button>
            </div>
          </main>
        );
      default:
        return null;
    }
  }

  return (
    <div className={`app-shell screen-${screen}`}>
      <AppHeader screen={screen} online={online} signedIn={Boolean(token)} onNavigate={setScreen} />
      {screenContent()}
      {message && <div className="toast" role="status">{message}</div>}
    </div>
  );
}

createRoot(document.getElementById("root")).render(<App />);