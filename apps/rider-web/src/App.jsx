import { useEffect, useRef, useState } from "react";
import { fetchOsrmRoute, reverseGeocodePhoton } from "../../../shared/maps/config.js";
import { LazyRideMap as RideMap } from "../../../shared/maps/LazyRideMap.jsx";
import { PlaceSearch } from "../../../shared/maps/PlaceSearch.jsx";
import { LegalPage } from "./components/LegalPage.jsx";
import { VehicleIcon } from "./components/VehicleIcon.jsx";
import { logout, sendOtp, verifyOtp } from "./services/authService.js";
import { cancelRide as cancelRideRequest, createRide, getRideHistory, getRideId, getRideStatus } from "./services/rideService.js";
import { connectRideSocket } from "./services/rideSocket.js";
import { getMyProfile, updateMyProfile } from "./services/userService.js";

const SESSION_KEY = "ridex.session";
const PATH_BY_SCREEN = {
  home: "/home",
  plan: "/plan",
  "ride-selection": "/rides",
  searching: "/searching",
  "driver-found": "/driver-found",
  "in-trip": "/trip",
  receipt: "/receipt",
  activity: "/activity",
  account: "/profile"
};
const SCREEN_BY_PATH = Object.fromEntries(
  Object.entries(PATH_BY_SCREEN).map(([screen, path]) => [path, screen])
);
const LEGAL_BY_PATH = { "/terms": "terms", "/privacy": "privacy" };
const VALID_PATHS = new Set(["/login", ...Object.keys(SCREEN_BY_PATH), ...Object.keys(LEGAL_BY_PATH)]);
const RIDES = [
  { id: "bike", name: "Bike", seats: 1 },
  { id: "auto", name: "Auto", seats: 3 },
  { id: "mini", name: "Cab Mini", seats: 4 },
  { id: "xl", name: "Cab XL", seats: 6 }
];

function formatFare(fare) {
  return new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 }).format(fare);
}

function normalizePath(path) {
  return VALID_PATHS.has(path) ? path : "/login";
}

function readSession() {
  try {
    const stored = JSON.parse(localStorage.getItem(SESSION_KEY) || "null");
    return stored?.token ? stored : null;
  } catch {
    localStorage.removeItem(SESSION_KEY);
    return null;
  }
}

function saveSession(token, user) {
  localStorage.setItem(SESSION_KEY, JSON.stringify({ token, user }));
}

function Icon({ name, size = 22 }) {
  const paths = {
    back: <path d="m15 18-6-6 6-6" />,
    search: <><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></>,
    pin: <><path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z" /><circle cx="12" cy="10" r="2.5" /></>,
    home: <><path d="m3 10 9-7 9 7" /><path d="M5 9v12h14V9M9 21v-7h6v7" /></>,
    activity: <><path d="M3 12h4l3-8 4 16 3-8h4" /></>,
    user: <><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></>,
    menu: <><path d="M4 6h16M4 12h16M4 18h16" /></>,
    plus: <><path d="M12 5v14M5 12h14" /></>,
    chevron: <path d="m9 18 6-6-6-6" />,
    close: <><path d="m18 6-12 12M6 6l12 12" /></>,
    shield: <><path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z" /><path d="m9 12 2 2 4-4" /></>,
    clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
    star: <path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9L12 3Z" />,
    check: <path d="m5 12 4 4L19 6" />,
    card: <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3 10h18" /></>,
    heart: <path d="M20.8 8.8c0 5-8.8 11-8.8 11s-8.8-6-8.8-11A4.8 4.8 0 0 1 12 6a4.8 4.8 0 0 1 8.8 2.8Z" />
  };

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths[name]}
    </svg>
  );
}

function Brand({ inverse = false }) {
  return <span className={`brand ${inverse ? "brand-inverse" : ""}`}>Ride<span>X</span></span>;
}

function SiteHeader({ auth, screen, legalPage, onNavigate, onOpenLegal, onSignIn }) {
  const items = auth.token
    ? [
        { key: "home", label: "Home", action: () => onNavigate("home") },
        { key: "activity", label: "Activity", action: () => onNavigate("activity") },
        { key: "account", label: "Account", action: () => onNavigate("account") }
      ]
    : [
        { key: "login", label: "Sign in", action: onSignIn },
        { key: "terms", label: "Terms", action: () => onOpenLegal("terms") },
        { key: "privacy", label: "Privacy", action: () => onOpenLegal("privacy") }
      ];
  const activeScreen = ["plan", "ride-selection", "searching", "driver-found", "in-trip", "receipt"].includes(screen)
    ? "home"
    : screen;
  const activeKey = auth.token ? activeScreen : legalPage || "login";

  return (
    <header className="site-header">
      <a
        className="site-brand"
        href={auth.token ? PATH_BY_SCREEN.home : "/login"}
        onClick={(event) => {
          event.preventDefault();
          auth.token ? onNavigate("home") : onSignIn();
        }}
        aria-label="RideX home"
      >
        <Brand />
      </a>
      <nav className="site-nav" aria-label="Main navigation">
        {items.map(({ key, label, action }) => (
          <button
            aria-current={activeKey === key ? "page" : undefined}
            className={`site-nav-link ${activeKey === key ? "site-nav-link-active" : ""}`}
            disabled={auth.checking && key === "login"}
            key={key}
            onClick={action}
          >
            {label}
          </button>
        ))}
      </nav>
      {auth.token && <span className="site-role">Rider</span>}
    </header>
  );
}

function PrimaryButton({ children, onClick, disabled = false, secondary = false, className = "", type = "button" }) {
  return (
    <button
      type={type}
      className={`button ${secondary ? "button-secondary" : "button-primary"} ${className}`}
      onClick={onClick}
      disabled={disabled}
    >
      {children}
    </button>
  );
}

function HeroCar() {
  return (
    <div className="hero-art" aria-hidden="true">
      <div className="hero-sun" />
      <div className="skyline skyline-back"><i /><i /><i /><i /><i /></div>
      <svg className="hero-car" viewBox="0 0 470 190">
        <path d="M67 103 104 48c9-13 22-20 38-20h166c17 0 31 8 42 21l44 54 39 15c12 5 19 15 19 28v20H20v-20c0-11 7-21 17-25l30-12Z" fill="#2f4bff" />
        <path d="m122 52 24-1h68v49H91l25-38c2-5 3-8 6-10Zm111-1h68c9 0 16 4 23 12l29 37h-120V51Z" fill="#dfe4ff" />
        <circle cx="111" cy="153" r="38" fill="#10131a" stroke="#fff" strokeWidth="12" />
        <circle cx="365" cy="153" r="38" fill="#10131a" stroke="#fff" strokeWidth="12" />
      </svg>
      <div className="road-lines"><i /><i /><i /><i /></div>
    </div>
  );
}

function AuthScreen({ onAuthenticated, onOpenLegal }) {
  const [step, setStep] = useState("phone");
  const [phoneInput, setPhoneInput] = useState("");
  const [otp, setOtp] = useState("");
  const [demoOtp, setDemoOtp] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const phone = `+91${phoneInput}`;

  async function requestCode(event) {
    event.preventDefault();
    if (!/^\d{10}$/.test(phoneInput)) {
      setError("Enter a valid 10-digit mobile number.");
      return;
    }

    setBusy(true);
    setError("");
    try {
      const result = await sendOtp(phone);
      setDemoOtp(result.otp || "");
      setStep("otp");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  async function submitCode(event) {
    event.preventDefault();
    if (!/^\d{6}$/.test(otp)) {
      setError("Enter the 6-digit code.");
      return;
    }

    setBusy(true);
    setError("");
    try {
      const result = await verifyOtp(phone, otp);
      await onAuthenticated(result.token, result.user);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-story">
        <div className="auth-copy">
          <p className="eyebrow">YOUR NEXT RIDE STARTS HERE</p>
          <h1>Your city,<br />one tap away.</h1>
          <p>Book a bike, auto or cab in seconds.</p>
        </div>
        <HeroCar />
        <div className="story-footnote"><span className="live-dot" /> Rides that move with you</div>
      </section>

      <section className="auth-card">
        <div className="auth-form-wrap">
          {step === "phone" ? (
            <>
              <p className="eyebrow auth-eyebrow">WELCOME TO RIDEX</p>
              <h2>Let's get you<br className="mobile-break" /> moving.</h2>
              <p className="auth-subtitle">Enter your mobile number to get started.</p>
              <form onSubmit={requestCode} className="auth-form">
                <label htmlFor="phone">Mobile number</label>
                <div className="phone-input-row">
                  <span className="country-code">+91 <span>▾</span></span>
                  <input
                    autoComplete="tel-national"
                    id="phone"
                    inputMode="numeric"
                    maxLength={10}
                    onChange={(event) => setPhoneInput(event.target.value.replace(/\D/g, ""))}
                    placeholder="98765 43210"
                    value={phoneInput}
                  />
                </div>
                {error && <p className="form-error" role="alert">{error}</p>}
                <PrimaryButton className="auth-submit" disabled={busy} type="submit">
                  {busy ? "Sending code..." : <>Send OTP <span aria-hidden="true">→</span></>}
                </PrimaryButton>
              </form>
              <p className="terms-copy">
                By continuing, you accept the{" "}
                <button className="legal-inline-link" onClick={() => onOpenLegal("terms")}>Terms</button>
                {" "}and{" "}
                <button className="legal-inline-link" onClick={() => onOpenLegal("privacy")}>Privacy Policy</button>.
              </p>
            </>
          ) : (
            <>
              <button className="text-back" onClick={() => { setStep("phone"); setOtp(""); setError(""); }}>
                <Icon name="back" size={18} /> Change number
              </button>
              <p className="eyebrow auth-eyebrow">VERIFY YOUR NUMBER</p>
              <h2>One quick<br className="mobile-break" /> check.</h2>
              <p className="auth-subtitle">We sent a 6-digit code to <strong>+91 {phoneInput}</strong>.</p>
              <form onSubmit={submitCode} className="auth-form">
                <label htmlFor="otp">Verification code</label>
                <input
                  autoComplete="one-time-code"
                  className="otp-input"
                  id="otp"
                  inputMode="numeric"
                  maxLength={6}
                  onChange={(event) => setOtp(event.target.value.replace(/\D/g, ""))}
                  placeholder="· · · · · ·"
                  value={otp}
                />
                {demoOtp && <p className="demo-code">Demo OTP <strong>{demoOtp}</strong></p>}
                {error && <p className="form-error" role="alert">{error}</p>}
                <PrimaryButton className="auth-submit" disabled={busy} type="submit">
                  {busy ? "Verifying..." : <>Verify & continue <span aria-hidden="true">→</span></>}
                </PrimaryButton>
              </form>
              <button className="resend-link" disabled={busy} onClick={requestCode}>Didn't get a code? <strong>Send again</strong></button>
            </>
          )}
          <div className="auth-safe-note"><Icon name="shield" size={17} /> Your number stays private and secure.</div>
        </div>
      </section>
    </main>
  );
}

function MapHeader({ onAccount, back, right }) {
  return (
    <header className="map-header">
      {back ? (
        <button className="round-button map-back" onClick={back} aria-label="Go back"><Icon name="back" /></button>
      ) : (
        <button className="round-button menu-button" onClick={onAccount} aria-label="Open account"><Icon name="menu" /></button>
      )}
      {right}
    </header>
  );
}

function HomeScreen({ profile, onNavigate, onStartPlan, setRideType, currentLocation }) {
  return (
    <main className="home-screen">
      <RideMap className="rider-home-map" currentLocation={currentLocation} />
      <MapHeader onAccount={() => onNavigate("account")} />
      <section className="home-sheet">
        <div className="sheet-handle" />
        <p className="eyebrow home-eyebrow">YOUR RIDEX</p>
        <h1>Good morning{profile?.firstName ? `, ${profile.firstName}` : ""}</h1>
        <button className="destination-search" onClick={() => onStartPlan()}>
          <Icon name="search" size={22} />
          <span>Where to?</span>
          <span className="search-shortcut">⌘ K</span>
        </button>
        <div className="ride-modes" aria-label="Choose a ride type">
          {[
            ["bike", "Bike"],
            ["auto", "Auto"],
            ["cab", "Cab"]
          ].map(([type, label]) => (
            <button className={`ride-mode ride-mode-${type}`} key={type} onClick={() => { setRideType(type === "cab" ? "mini" : type); onStartPlan(); }}>
              <VehicleIcon type={type} />
              <span>{label}</span>
            </button>
          ))}
        </div>
      </section>
    </main>
  );
}

function ScreenHeader({ title, onBack, tag }) {
  return (
    <header className="screen-header">
      <button className="round-button" onClick={onBack} aria-label="Go back"><Icon name="back" /></button>
      <div><h1>{title}</h1>{tag && <span>{tag}</span>}</div>
    </header>
  );
}

function PlanScreen({
  destination,
  setDestination,
  destinationPlace,
  setDestinationPlace,
  pickup,
  setPickup,
  pickupPlace,
  setPickupPlace,
  currentLocation,
  onUseCurrentLocation,
  stops,
  setStops,
  onBack,
  onContinue
}) {
  const [mapTarget, setMapTarget] = useState("pickup");
  const [mapPickBusy, setMapPickBusy] = useState(false);
  const [mapPickError, setMapPickError] = useState("");
  const mapPickController = useRef(null);

  useEffect(() => () => mapPickController.current?.abort(), []);

  async function chooseMapPoint(point) {
    mapPickController.current?.abort();
    const controller = new AbortController();
    mapPickController.current = controller;
    const target = mapTarget;
    setMapPickBusy(true);
    setMapPickError("");
    let place;
    try {
      const reverseGeocoded = await reverseGeocodePhoton(
        point.latitude,
        point.longitude,
        controller.signal
      );
      place = {
        ...point,
        address: reverseGeocoded?.address || `${point.latitude.toFixed(5)}, ${point.longitude.toFixed(5)}`
      };
    } catch (error) {
      if (
        error.name === "AbortError" ||
        controller.signal.aborted ||
        mapPickController.current !== controller
      ) {
        return;
      }
      place = {
        ...point,
        address: `${point.latitude.toFixed(5)}, ${point.longitude.toFixed(5)}`
      };
      setMapPickError(error.message);
    } finally {
      if (mapPickController.current === controller) setMapPickBusy(false);
    }

    if (mapPickController.current !== controller) return;
    if (target === "pickup") {
      setPickup(place.address);
      setPickupPlace(place);
    } else {
      setDestination(place.address);
      setDestinationPlace(place);
    }
  }

  return (
    <main className="plan-page">
      <ScreenHeader onBack={onBack} title="Plan your ride" />
      <section className="plan-fields">
        <div className="route-rail" aria-hidden="true"><span /><i /><span /></div>
        <label className="field-label" htmlFor="pickup">Pickup</label>
        <PlaceSearch
          id="pickup"
          value={pickup}
          bias={currentLocation}
          onChange={(value) => {
            setPickup(value);
            setPickupPlace(null);
          }}
          onSelect={(place) => {
            setPickup(place.address);
            setPickupPlace(place);
          }}
          placeholder="Search pickup location"
        />
        <button className="current-location-button" onClick={onUseCurrentLocation} type="button">Use current location</button>
        {stops.map((stop, index) => (
          <div className="extra-stop" key={index}>
            <label className="field-label" htmlFor={`stop-${index}`}>Stop {index + 1}</label>
            <input id={`stop-${index}`} className="text-field" value={stop} placeholder="Add a stop" onChange={(event) => setStops(stops.map((item, itemIndex) => itemIndex === index ? event.target.value : item))} />
            <button className="remove-stop" onClick={() => setStops(stops.filter((_, itemIndex) => itemIndex !== index))} aria-label="Remove stop"><Icon name="close" size={17} /></button>
          </div>
        ))}
        <label className="field-label" htmlFor="destination">Drop</label>
        <div className="destination-field-wrap">
          <PlaceSearch
            id="destination"
            value={destination}
            bias={currentLocation}
            onChange={(value) => {
              setDestination(value);
              setDestinationPlace(null);
            }}
            onSelect={(place) => {
              setDestination(place.address);
              setDestinationPlace(place);
            }}
            placeholder="Enter destination"
          />
        </div>
        <div className="plan-actions">
          <button className="outline-pill" onClick={() => setStops([...stops, ""])}><Icon name="plus" size={18} /> Add stop</button>
          <button className={`outline-pill ${mapTarget === "pickup" ? "pill-selected" : ""}`} onClick={() => setMapTarget("pickup")}><Icon name="pin" size={18} /> Pick pickup on map</button>
          <button className={`outline-pill ${mapTarget === "destination" ? "pill-selected" : ""}`} onClick={() => setMapTarget("destination")}><Icon name="pin" size={18} /> Pick drop-off on map</button>
        </div>
        <RideMap
          className="plan-picker-map"
          pickup={pickupPlace || (pickup ? { address: pickup } : null)}
          destination={destinationPlace || (destination ? { address: destination } : null)}
          currentLocation={currentLocation}
          onMapPick={chooseMapPoint}
        />
        {mapPickBusy && <p className="map-hint" role="status">Looking up the selected location…</p>}
        {mapPickError && <p className="map-error" role="alert">{mapPickError} The coordinates are still selected.</p>}
        <button className="button button-primary plan-continue" disabled={!pickup.trim() || !destination.trim()} onClick={onContinue}>
          Review ride options
        </button>
      </section>
    </main>
  );
}

function RideSelection({ selectedRide, setSelectedRide, pickupPlace, destinationPlace, estimatedFare, distanceKm, fareLoading, fareError, onBack, onBook, booking, notify }) {
  const [couponOpen, setCouponOpen] = useState(false);
  const [coupon, setCoupon] = useState("");
  const [couponApplied, setCouponApplied] = useState(false);
  const selected = RIDES.find((ride) => ride.id === selectedRide) || RIDES[1];

  return (
    <main className="ride-screen ride-selection-screen">
      <RideMap className="map-canvas" pickup={pickupPlace} destination={destinationPlace} />
      <MapHeader back={onBack} right={<span className="distance-chip"><Icon name="pin" size={15} /> Route preview</span>} />
      <section className="ride-sheet">
        <div className="sheet-handle" />
        <div className="ride-sheet-heading">
          <div><p className="eyebrow">YOUR RIDE, YOUR WAY</p><h1>Choose a ride</h1></div>
          <span className="destination-chip"><Icon name="pin" size={14} /> {destinationPlace?.address || "Your destination"}</span>
        </div>
        <div className="ride-options">
          {RIDES.map((ride) => (
            <button
              aria-pressed={selectedRide === ride.id}
              className={`ride-option ${selectedRide === ride.id ? "ride-option-selected" : ""}`}
              key={ride.id}
              onClick={() => setSelectedRide(ride.id)}
            >
              <VehicleIcon type={ride.id === "mini" || ride.id === "xl" ? "cab" : ride.id} />
              <span className="ride-option-copy"><strong>{ride.name}</strong><small>{ride.seats} {ride.seats === 1 ? "seat" : "seats"}</small></span>
              <strong className="ride-fare">{estimatedFare == null ? "—" : `₹${formatFare(estimatedFare)}`}</strong>
            </button>
          ))}
        </div>
        <div className="ride-extras">
          <div className="payment-choice">
            <span className="payment-icon"><Icon name="card" size={17} /></span>
            Pay by <strong>Cash only</strong>
          </div>
          <span className="ride-footnote">{fareLoading ? "Calculating route fare…" : distanceKm == null ? "Route distance unavailable" : `${distanceKm.toFixed(2)} km × ₹4/km`}</span>
          {couponApplied ? (
            <button className="coupon-applied" onClick={() => { setCouponApplied(false); setCoupon(""); }}>✓ {coupon.toUpperCase()} applied</button>
          ) : (
            <button className="coupon-link" onClick={() => setCouponOpen(!couponOpen)}>Apply coupon</button>
          )}
        </div>
        {couponOpen && !couponApplied && (
          <form className="coupon-form" onSubmit={(event) => { event.preventDefault(); if (coupon.trim()) { setCouponApplied(true); setCouponOpen(false); notify("Coupon applied. Your ride is ready."); } }}>
            <input aria-label="Coupon code" onChange={(event) => setCoupon(event.target.value)} placeholder="Enter promo code" value={coupon} />
            <button type="submit" disabled={!coupon.trim()}>Apply</button>
          </form>
        )}
        {fareError && <p className="map-error" role="alert">{fareError}</p>}
        <PrimaryButton className="book-button" disabled={booking || fareLoading || estimatedFare == null} onClick={onBook}>
          {booking ? "Booking your ride…" : fareLoading ? "Calculating fare…" : <>Book {selected.name} <span>· {estimatedFare == null ? "Fare unavailable" : `₹${formatFare(estimatedFare)}`}</span><b>→</b></>}
        </PrimaryButton>
        <p className="ride-footnote"><Icon name="shield" size={14} /> Free cancellation for the next 2 minutes</p>
      </section>
    </main>
  );
}

function SearchingScreen({ selectedRide, ride, pickupPlace, destinationPlace, onCancel, cancelling }) {
  const selected = RIDES.find((ride) => ride.id === selectedRide) || RIDES[1];
  const status = getRideStatus(ride);
  return (
    <main className="ride-screen full-map-screen">
      <RideMap className="map-canvas" pickup={ride?.pickup || pickupPlace} destination={ride?.dropoff || destinationPlace} />
      <MapHeader back={onCancel} right={<span className="arrival-chip">Looking nearby</span>} />
      <section className="status-sheet">
        <div className="sheet-handle" />
        <span className="status-orbit"><span /></span>
        <p className="eyebrow">RIDE REQUEST SENT</p>
        <h1>{status === "accepted" ? "Your driver is on the way" : <>Finding your<br />driver</>}</h1>
        <p className="status-subtitle">{selected.name} · {ride?.estimatedFare == null ? "Fare pending" : `₹${formatFare(ride.estimatedFare)} cash`}</p>
        <div className="progress-track"><span className="progress-animated" /></div>
        <p className="status-subtitle">We’ll let you know as soon as a driver accepts.</p>
        <button className="cancel-button" disabled={cancelling} onClick={onCancel}>
          {cancelling ? "Cancelling…" : "Cancel request"}
        </button>
      </section>
    </main>
  );
}

function DriverFoundScreen({ onCancel, ride, pickupPlace, destinationPlace, driverLocation, cancelling, notify }) {
  const driver = ride?.driver || ride?.driverDetails || {};
  const driverName = String(driver.name || ride?.driverName || "Your driver");
  const vehicle = driver.vehicle || ride?.vehicle || {};
  const vehicleLabel = [vehicle.color, vehicle.make, vehicle.model].filter(Boolean).join(" ") || vehicle.type || "RideX driver";
  const plate = vehicle.registrationNumber || driver.registrationNumber;
  return (
    <main className="ride-screen full-map-screen">
      <RideMap
        className="map-canvas"
        pickup={ride?.pickup || pickupPlace}
        destination={ride?.dropoff || destinationPlace}
        driverLocation={driverLocation}
      />
      <MapHeader back={onCancel} right={<span className="arrival-chip"><span className="live-dot" /> Driver accepted</span>} />
      <section className="driver-sheet">
        <div className="sheet-handle" />
        {ride?.pickupPin && <div className="pin-share"><span>Share PIN with driver</span><strong>{ride.pickupPin}</strong></div>}
        <div className="driver-card">
          <span className="driver-avatar">{driverName.split(/\s+/).map((part) => part[0]).join("").slice(0, 2).toUpperCase()}</span>
          <span className="driver-details"><strong>{driverName}</strong><small>{vehicleLabel}</small></span>
          {plate && <span className="plate-number">{plate}</span>}
        </div>
        {driverLocation && <p className="live-location" role="status">Driver location updated · {driverLocation.latitude.toFixed(4)}, {driverLocation.longitude.toFixed(4)}</p>}
        <div className="driver-actions">
          {driver.phone && <a className="driver-action" href={`tel:${driver.phone}`}>Call</a>}
          <button className="driver-action" onClick={() => notify("Chat will be available when your driver connects.")}>Chat</button>
          <button className="driver-action driver-cancel" disabled={cancelling} onClick={onCancel}>{cancelling ? "Cancelling…" : "Cancel"}</button>
        </div>
      </section>
    </main>
  );
}

function TripScreen({ ride, pickupPlace, destinationPlace, driverLocation, notify }) {
  const dropoffAddress = ride?.dropoff?.address || destinationPlace?.address || "Your destination";

  async function shareTrip() {
    const shareText = "I'm on a RideX trip. Track my journey with RideX.";
    try {
      if (navigator.share) await navigator.share({ title: "My RideX trip", text: shareText });
      else if (navigator.clipboard) {
        await navigator.clipboard.writeText(shareText);
        notify("Trip details copied. Share them with someone you trust.");
      } else {
        notify("Your trip is in progress. Share your ride details with someone you trust.");
      }
    } catch (error) {
      if (error.name !== "AbortError") notify("Couldn't open sharing on this device.");
    }
  }

  return (
    <main className="ride-screen full-map-screen">
      <RideMap
        className="map-canvas"
        pickup={ride?.pickup || pickupPlace}
        destination={ride?.dropoff || destinationPlace}
        driverLocation={driverLocation}
      />
      <MapHeader back={() => notify("Your trip is in progress.")} right={<button className="sos-button" onClick={() => notify("Demo only: emergency services are not connected.")}>SOS</button>} />
      <section className="trip-sheet">
        <div className="sheet-handle" />
        <p className="eyebrow">ENJOY THE RIDE</p>
        <h1>On the way</h1>
        <p className="trip-destination"><strong>{dropoffAddress}</strong><span>Live route</span></p>
        <div className="trip-safe-card"><Icon name="shield" size={20} /><span><strong>Ride in progress</strong><small>{driverLocation ? "Driver location is updating on the map." : "Your driver will complete the trip at drop-off."}</small></span></div>
        <button className="share-trip-button" onClick={shareTrip}>Share trip with family <Icon name="chevron" size={18} /></button>
        <p className="status-subtitle">Your driver will complete the trip when you arrive.</p>
      </section>
    </main>
  );
}

function ReceiptScreen({ ride, onHome, notify }) {
  const [paid, setPaid] = useState(false);
  const fare = ride?.estimatedFare;
  const distanceKm = ride?.distanceKm;

  function completePayment() {
    setPaid(true);
    notify("Cash payment recorded. Thanks for riding!");
    setTimeout(onHome, 1200);
  }

  return (
    <main className="receipt-page">
      <div className="receipt-topline"><span className="receipt-check"><Icon name="check" size={20} /></span></div>
      <p className="eyebrow">RIDE COMPLETE</p>
      <h1>You have arrived</h1>
      <section className="fare-card">
        <span>Total fare</span>
        <strong>{typeof fare === "number" ? `₹${formatFare(fare)}` : "Fare unavailable"}</strong>
        <small>{ride?.rideType || "Ride"} · {typeof distanceKm === "number" ? `${distanceKm.toFixed(2)} km` : "distance unavailable"}</small>
      </section>
      <div className="fare-lines">
        <p><span>Distance fare · ₹4/km</span><strong>{typeof distanceKm === "number" ? `${distanceKm.toFixed(2)} km` : "—"}</strong></p>
        <p><span>Payment method</span><strong>Cash only</strong></p>
      </div>
      <div className="receipt-actions">
        <PrimaryButton disabled={paid || typeof fare !== "number"} onClick={completePayment}>{paid ? "Payment noted" : typeof fare === "number" ? `I paid ₹${formatFare(fare)} in cash` : "Fare unavailable"}</PrimaryButton>
      </div>
    </main>
  );
}

function AccountScreen({ profile, onSave, onLogout, onNavigate, onOpenLegal, onBack, busy }) {
  const [firstName, setFirstName] = useState(profile?.firstName || "");
  const [lastName, setLastName] = useState(profile?.lastName || "");
  const [email, setEmail] = useState(profile?.email || "");
  const [edit, setEdit] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    setFirstName(profile?.firstName || "");
    setLastName(profile?.lastName || "");
    setEmail(profile?.email || "");
  }, [profile]);

  async function save(event) {
    event.preventDefault();
    const changes = {};
    if (firstName.trim() && firstName.trim() !== profile?.firstName) changes.firstName = firstName.trim();
    if (lastName.trim() && lastName.trim() !== profile?.lastName) changes.lastName = lastName.trim();
    if (email.trim() !== (profile?.email || "")) changes.email = email.trim() || null;

    if (!Object.keys(changes).length) {
      setEdit(false);
      return;
    }

    setError("");
    try {
      await onSave(changes);
      setEdit(false);
    } catch (saveError) {
      setError(saveError.message);
    }
  }

  return (
    <main className="utility-page">
      <header className="utility-header utility-header-with-back">
        <button className="round-button" onClick={onBack} aria-label="Go back"><Icon name="back" /></button>
        <div><p className="eyebrow">YOUR RIDEX</p><h1>Account</h1></div>
      </header>
      <section className="account-profile-card">
        <span className="profile-avatar">{profile?.firstName?.[0]?.toUpperCase() || <Icon name="user" />}</span>
        <div><strong>{[profile?.firstName, profile?.lastName].filter(Boolean).join(" ") || "Your profile"}</strong><span>{profile?.phone || "Add your name to personalize your account"}</span></div>
        <button className="edit-profile-button" onClick={() => setEdit(!edit)}>{edit ? "Cancel" : "Edit"}</button>
      </section>
      {edit && (
        <form className="profile-edit-form" onSubmit={save}>
          <div className="profile-form-grid">
            <label>First name<input maxLength={50} onChange={(event) => setFirstName(event.target.value)} placeholder="Your first name" value={firstName} /></label>
            <label>Last name<input maxLength={50} onChange={(event) => setLastName(event.target.value)} placeholder="Your last name" value={lastName} /></label>
          </div>
          <label>Email address<input autoComplete="email" onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" type="email" value={email} /></label>
          {error && <p className="form-error" role="alert">{error}</p>}
          <PrimaryButton disabled={busy} type="submit">{busy ? "Saving..." : "Save changes"}</PrimaryButton>
        </form>
      )}
      <section className="account-list">
        <button className="account-row" onClick={() => setEdit(true)}><span className="account-row-icon"><Icon name="user" /></span><span><strong>Personal information</strong><small>Manage your profile details</small></span><Icon name="chevron" size={18} /></button>
        <button className="account-row" onClick={() => onNavigate("activity")}><span className="account-row-icon"><Icon name="clock" /></span><span><strong>Your rides</strong><small>See your recent ride activity</small></span><Icon name="chevron" size={18} /></button>
        <div className="account-row static-row"><span className="account-row-icon"><Icon name="card" /></span><span><strong>Payment method</strong><small>Cash only · pay your driver directly</small></span><span className="payment-tag">CASH</span></div>
      </section>
      <button className="logout-button" onClick={onLogout}>Log out <span>↗</span></button>
      <div className="account-legal-links">
        <span>Legal</span>
        <button onClick={() => onOpenLegal("terms")}>Terms of service</button>
        <button onClick={() => onOpenLegal("privacy")}>Privacy policy</button>
      </div>
      <p className="version-label">RideX Rider · Made for getting there</p>
    </main>
  );
}

function ActivityScreen({ token, onNavigate, onBack }) {
  const [apiResponse, setApiResponse] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    setApiResponse(null);
    getRideHistory(token)
      .then((response) => {
        if (!Array.isArray(response?.rides)) {
          throw new Error("Ride history API returned an invalid response.");
        }
        if (active) setApiResponse(response);
      })
      .catch((requestError) => {
        if (active) setError(requestError.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [token]);

  const rides = apiResponse?.rides || [];

  return (
    <main className="utility-page">
      <header className="utility-header utility-header-with-back">
        <button className="round-button" onClick={onBack} aria-label="Go back"><Icon name="back" /></button>
        <div><p className="eyebrow">YOUR JOURNEYS</p><h1>Activity</h1></div>
      </header>
      <section className="activity-list">
        <p className="section-heading"><span>RIDE HISTORY</span><small>API</small></p>
        {loading && <p role="status">Loading ride history…</p>}
        {error && <p className="form-error" role="alert">{error}</p>}
        {!loading && !error && rides.length === 0 && <p>No rides were returned by the API.</p>}
        {rides.map((ride) => (
          <article className="activity-card activity-card-api" key={ride._id || ride.id}>
            <span className={`activity-vehicle ${ride.rideType === "mini" || ride.rideType === "xl" ? "cab" : ""}`}>
              <VehicleIcon type={ride.rideType === "mini" || ride.rideType === "xl" ? "cab" : ride.rideType || "auto"} />
            </span>
            <span className="activity-details">
              <strong>{ride.pickup?.address || "Pickup unavailable"} → {ride.dropoff?.address || "Drop-off unavailable"}</strong>
              <small>{ride.status || "Status unavailable"} · {ride.createdAt ? new Date(ride.createdAt).toLocaleString() : "Date unavailable"}</small>
            </span>
            <span className="activity-fare">{typeof ride.estimatedFare === "number" ? `₹${formatFare(ride.estimatedFare)}` : "—"}</span>
          </article>
        ))}
        {apiResponse && (
          <details className="activity-api-response">
            <summary>View raw API response</summary>
            <pre>{JSON.stringify(apiResponse, null, 2)}</pre>
          </details>
        )}
      </section>
      <PrimaryButton className="activity-ride-button" onClick={() => onNavigate("plan")}>Plan a new ride <span>→</span></PrimaryButton>
    </main>
  );
}

function Toast({ message, onClose }) {
  if (!message) return null;
  return <div className="toast" role="status"><span>{message}</span><button aria-label="Dismiss notification" onClick={onClose}><Icon name="close" size={18} /></button></div>;
}

export default function App() {
  const [auth, setAuth] = useState({ checking: true, token: null, profile: null });
  const [currentRide, setCurrentRide] = useState(null);
  const [driverLocation, setDriverLocation] = useState(null);
  const [rideBusy, setRideBusy] = useState(false);
  const [route, setRoute] = useState(() => normalizePath(window.location.pathname));
  const [screen, setScreen] = useState(() => SCREEN_BY_PATH[normalizePath(window.location.pathname)] || "home");
  const [destination, setDestination] = useState("");
  const [pickup, setPickup] = useState("Current location");
  const [pickupPlace, setPickupPlace] = useState(null);
  const [destinationPlace, setDestinationPlace] = useState(null);
  const [currentLocation, setCurrentLocation] = useState(null);
  const [stops, setStops] = useState([]);
  const [selectedRide, setSelectedRide] = useState("auto");
  const [routeDistanceKm, setRouteDistanceKm] = useState(null);
  const [fareLoading, setFareLoading] = useState(false);
  const [fareError, setFareError] = useState("");
  const [profileBusy, setProfileBusy] = useState(false);
  const [toastMessage, setToastMessage] = useState("");
  const [legalPage, setLegalPage] = useState(() => LEGAL_BY_PATH[normalizePath(window.location.pathname)] || null);
  const legalReturnPath = useRef("/login");
  const activeRideId = getRideId(currentRide);
  const estimatedFare = routeDistanceKm == null ? null : Math.round(routeDistanceKm * 400) / 100;

  useEffect(() => {
    if (screen !== "ride-selection") return undefined;

    const pickupCoordinates = pickupPlace;
    const destinationCoordinates = destinationPlace;
    if (
      !Number.isFinite(pickupCoordinates?.latitude) ||
      !Number.isFinite(pickupCoordinates?.longitude) ||
      !Number.isFinite(destinationCoordinates?.latitude) ||
      !Number.isFinite(destinationCoordinates?.longitude)
    ) {
      setRouteDistanceKm(null);
      setFareLoading(false);
      setFareError("Select pickup and drop-off from search or the map to calculate the fare.");
      return undefined;
    }

    const controller = new AbortController();
    setRouteDistanceKm(null);
    setFareLoading(true);
    setFareError("");
    fetchOsrmRoute(pickupCoordinates, destinationCoordinates, controller.signal)
      .then((routeDetails) => {
        if (routeDetails.distanceKm <= 0) {
          throw new Error("Pickup and drop-off must be different locations.");
        }
        setRouteDistanceKm(routeDetails.distanceKm);
      })
      .catch((error) => {
        if (error.name !== "AbortError") {
          setFareError(`Could not calculate the route fare: ${error.message}`);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setFareLoading(false);
      });
    return () => controller.abort();
  }, [
    screen,
    pickupPlace?.latitude,
    pickupPlace?.longitude,
    destinationPlace?.latitude,
    destinationPlace?.longitude
  ]);

  function navigateToPath(path, { replace = false } = {}) {
    const historyMethod = replace ? "replaceState" : "pushState";
    if (window.location.pathname !== path) {
      window.history[historyMethod]({ rideX: true }, "", path);
    }

    setRoute(path);
    setLegalPage(LEGAL_BY_PATH[path] || null);
    if (SCREEN_BY_PATH[path]) {
      setScreen(SCREEN_BY_PATH[path]);
    }
  }

  function navigateScreen(target, options) {
    navigateToPath(PATH_BY_SCREEN[target] || PATH_BY_SCREEN.home, options);
  }

  function openLegalPage(type, options = {}) {
    if (!legalPage) {
      legalReturnPath.current = route;
    }
    navigateToPath(type === "privacy" ? "/privacy" : "/terms", options);
  }

  function returnFromLegal() {
    const fallback = auth.token ? PATH_BY_SCREEN.home : "/login";
    navigateToPath(legalReturnPath.current || fallback, { replace: true });
  }

  useEffect(() => {
    let active = true;
    const stored = readSession();
    if (!stored) {
      setAuth({ checking: false, token: null, profile: null });
      return () => { active = false; };
    }

    setAuth({ checking: true, token: stored.token, profile: stored.user || null });
    if (LEGAL_BY_PATH[route]) {
      legalReturnPath.current = PATH_BY_SCREEN.home;
    }
    getMyProfile(stored.token)
      .then(({ user }) => {
        if (!active) return;
        saveSession(stored.token, user);
        setAuth({ checking: false, token: stored.token, profile: user });
      })
      .catch((error) => {
        if (!active) return;
        if (error.status === 401) {
          localStorage.removeItem(SESSION_KEY);
          setAuth({ checking: false, token: null, profile: null });
          return;
        }
        setAuth({ checking: false, token: stored.token, profile: stored.user || null });
        setToastMessage("Couldn't refresh your profile. Check that the services are running.");
      });

    return () => { active = false; };
  }, []);

  useEffect(() => {
    function syncRouteFromLocation() {
      const path = normalizePath(window.location.pathname);
      if (path !== window.location.pathname) {
        window.history.replaceState({ rideX: true }, "", path);
      }
      setRoute(path);
      setLegalPage(LEGAL_BY_PATH[path] || null);
      if (SCREEN_BY_PATH[path]) {
        setScreen(SCREEN_BY_PATH[path]);
      }
    }

    window.addEventListener("popstate", syncRouteFromLocation);
    return () => window.removeEventListener("popstate", syncRouteFromLocation);
  }, []);

  useEffect(() => {
    if (auth.checking) return;

    let redirect = null;
    if (auth.token && (route === "/login" || !VALID_PATHS.has(route))) {
      redirect = PATH_BY_SCREEN.home;
    } else if (!auth.token && SCREEN_BY_PATH[route]) {
      redirect = "/login";
    }

    if (redirect) {
      navigateToPath(redirect, { replace: true });
    } else if (window.location.pathname !== route) {
      window.history.replaceState({ rideX: true }, "", route);
    }
  }, [auth.checking, auth.token, route]);

  useEffect(() => {
    if (!toastMessage) return undefined;
    const timer = setTimeout(() => setToastMessage(""), 3800);
    return () => clearTimeout(timer);
  }, [toastMessage]);

  useEffect(() => {
    if (!auth.token || !activeRideId) return undefined;

    const socket = connectRideSocket(auth.token);
    const matchesActiveRide = (event) => {
      const eventRideId = getRideId(event);
      return !eventRideId || eventRideId === activeRideId;
    };
    const joinRide = () => socket.emit("ride:join", { rideId: activeRideId });
    const updateRide = (event, status) => {
      if (!matchesActiveRide(event)) return;
      const update = event?.ride || event?.data?.ride || event?.data || event;
      setCurrentRide((ride) => ({ ...ride, ...update, status: status || getRideStatus(event) || ride?.status }));
    };
    const handleRideStatus = (event) => {
      if (!matchesActiveRide(event)) return;
      const status = getRideStatus(event);
      updateRide(event, status);
      if (status === "accepted") navigateScreen("driver-found");
      if (status === "in_progress") navigateScreen("in-trip");
      if (status === "completed") navigateScreen("receipt");
      if (status === "arrived") notify("Your driver has arrived.");
      if (status === "cancelled" || status === "expired") {
        setCurrentRide(null);
        setDriverLocation(null);
        navigateScreen("home");
        notify(status === "expired" ? "The ride request expired." : "The ride was cancelled.");
      }
    };
    const handleRideAccepted = (event) => {
      updateRide(event, "accepted");
      if (matchesActiveRide(event)) {
        navigateScreen("driver-found");
        notify("Your driver accepted the ride.");
      }
    };
    const handleRideClosed = (message) => (event) => {
      if (!matchesActiveRide(event)) return;
      setCurrentRide(null);
      setDriverLocation(null);
      navigateScreen("home");
      notify(message);
    };
    const handleDriverLocation = (event) => {
      if (!matchesActiveRide(event)) return;
      const location = event?.driverLocation || event?.location || event;
      const latitude = Number(location?.latitude);
      const longitude = Number(location?.longitude);
      if (Number.isFinite(latitude) && Number.isFinite(longitude)) {
        setDriverLocation({ latitude, longitude });
      }
    };
    const handleSocketError = () => notify("Reconnecting to your ride updates…");
    const handleCancelled = handleRideClosed("The ride was cancelled.");
    const handleExpired = handleRideClosed("The ride request expired.");

    socket.on("connect", joinRide);
    socket.on("ride:accepted", handleRideAccepted);
    socket.on("ride:status", handleRideStatus);
    socket.on("ride:cancelled", handleCancelled);
    socket.on("ride:expired", handleExpired);
    socket.on("driver:location", handleDriverLocation);
    socket.on("connect_error", handleSocketError);
    if (socket.connected) joinRide();

    return () => {
      socket.off("connect", joinRide);
      socket.off("ride:accepted", handleRideAccepted);
      socket.off("ride:status", handleRideStatus);
      socket.off("ride:cancelled", handleCancelled);
      socket.off("ride:expired", handleExpired);
      socket.off("driver:location", handleDriverLocation);
      socket.off("connect_error", handleSocketError);
      socket.disconnect();
    };
  }, [auth.token, activeRideId]);

  function notify(message) {
    setToastMessage(message);
  }

  async function handleAuthenticated(token, authUser) {
    saveSession(token, authUser);
    setAuth({ checking: false, token, profile: authUser });
    navigateScreen("home", { replace: true });
    try {
      const { user } = await getMyProfile(token);
      saveSession(token, user);
      setAuth({ checking: false, token, profile: user });
    } catch (error) {
      if (error.status === 401) {
        localStorage.removeItem(SESSION_KEY);
        setAuth({ checking: false, token: null, profile: null });
        throw error;
      }
      notify("You're signed in. Your profile will load when the user service is available.");
    }
  }

  async function handleLogout() {
    const token = auth.token;
    try {
      await logout(token);
    } catch (error) {
      if (error.status !== 401) notify(error.message);
    } finally {
      localStorage.removeItem(SESSION_KEY);
      setAuth({ checking: false, token: null, profile: null });
      navigateToPath("/login", { replace: true });
    }
  }

  async function handleProfileSave(changes) {
    setProfileBusy(true);
    try {
      const { user } = await updateMyProfile(auth.token, changes);
      saveSession(auth.token, user);
      setAuth((current) => ({ ...current, profile: user }));
      notify("Your profile has been updated.");
    } finally {
      setProfileBusy(false);
    }
  }

  function openPlan(prefill = "") {
    if (prefill) {
      setDestination(prefill);
      setDestinationPlace(null);
    }
    navigateScreen("plan");
  }

  function navigate(target) {
    if (target === "plan") openPlan();
    else navigateScreen(target);
  }

  function continueToRideSelection() {
    navigateScreen("ride-selection");
  }

  function useCurrentLocation() {
    if (!navigator.geolocation) {
      notify("Location access is not available in this browser.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const place = {
          address: "Current location",
          latitude: coords.latitude,
          longitude: coords.longitude
        };
        setCurrentLocation(place);
        setPickup(place.address);
        setPickupPlace(place);
      },
      (error) => notify(`Could not read your location: ${error.message}`),
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 }
    );
  }

  async function bookRide() {
    if (rideBusy) return;
    if (routeDistanceKm == null) {
      notify("Calculate a route with pickup and drop-off coordinates before booking.");
      return;
    }
    setRideBusy(true);
    try {
      const result = await createRide(auth.token, {
        pickup: {
          address: pickup,
          latitude: pickupPlace?.latitude ?? null,
          longitude: pickupPlace?.longitude ?? null
        },
        dropoff: {
          address: destination,
          latitude: destinationPlace?.latitude ?? null,
          longitude: destinationPlace?.longitude ?? null
        },
        rideType: selectedRide,
        distanceKm: routeDistanceKm
      });
      const bookedRide = result?.ride || result?.data?.ride || result?.data || result;
      if (!getRideId(bookedRide)) {
        throw new Error("The ride service did not return a ride ID. Please try again.");
      }
      setCurrentRide(bookedRide);
      setDriverLocation(null);
      navigateScreen("searching");
      notify("Ride booked. Finding a nearby driver…");
    } catch (error) {
      notify(error.message);
    } finally {
      setRideBusy(false);
    }
  }

  async function cancelRide() {
    if (rideBusy) return;
    if (!activeRideId) {
      navigateScreen("home");
      return;
    }

    setRideBusy(true);
    try {
      await cancelRideRequest(auth.token, activeRideId);
      setCurrentRide(null);
      setDriverLocation(null);
      navigateScreen("home");
      notify("Ride request cancelled.");
    } catch (error) {
      notify(error.message);
    } finally {
      setRideBusy(false);
    }
  }

  const siteHeader = (
    <SiteHeader
      auth={auth}
      screen={screen}
      legalPage={legalPage}
      onNavigate={navigate}
      onOpenLegal={openLegalPage}
      onSignIn={() => navigateToPath("/login", { replace: true })}
    />
  );

  if (auth.checking) {
    return (
      <div className="app-shell">
        {siteHeader}
        <main className="loading-screen"><span className="loading-spinner" /><p>Getting your RideX ready</p></main>
      </div>
    );
  }

  if (!auth.token) {
    return (
      <div className="app-shell">
        {siteHeader}
        <div hidden={Boolean(legalPage)}>
          <AuthScreen onAuthenticated={handleAuthenticated} onOpenLegal={openLegalPage} />
        </div>
        {legalPage && <LegalPage type={legalPage} onBack={returnFromLegal} onSwitch={(type) => openLegalPage(type, { replace: true })} />}
        <Toast message={toastMessage} onClose={() => setToastMessage("")} />
      </div>
    );
  }

  const mapPickup = currentRide?.pickup || pickupPlace;
  const mapDestination = currentRide?.dropoff || destinationPlace;
  let content;
  switch (screen) {
    case "plan":
      content = (
        <PlanScreen
          destination={destination}
          setDestination={setDestination}
          destinationPlace={destinationPlace}
          setDestinationPlace={setDestinationPlace}
          pickup={pickup}
          setPickup={setPickup}
          pickupPlace={pickupPlace}
          setPickupPlace={setPickupPlace}
          currentLocation={currentLocation}
          onUseCurrentLocation={useCurrentLocation}
          stops={stops}
          setStops={setStops}
          onBack={() => navigateScreen("home")}
          onContinue={continueToRideSelection}
        />
      );
      break;
    case "ride-selection":
      content = <RideSelection selectedRide={selectedRide} setSelectedRide={setSelectedRide} pickupPlace={mapPickup} destinationPlace={mapDestination} estimatedFare={estimatedFare} distanceKm={routeDistanceKm} fareLoading={fareLoading} fareError={fareError} onBack={() => navigateScreen("plan")} onBook={bookRide} booking={rideBusy} notify={notify} />;
      break;
    case "searching":
      content = <SearchingScreen selectedRide={selectedRide} ride={currentRide} pickupPlace={mapPickup} destinationPlace={mapDestination} onCancel={cancelRide} cancelling={rideBusy} />;
      break;
    case "driver-found":
      content = <DriverFoundScreen onCancel={cancelRide} ride={currentRide} pickupPlace={mapPickup} destinationPlace={mapDestination} driverLocation={driverLocation} cancelling={rideBusy} notify={notify} />;
      break;
    case "in-trip":
      content = <TripScreen ride={currentRide} pickupPlace={mapPickup} destinationPlace={mapDestination} driverLocation={driverLocation} notify={notify} />;
      break;
    case "receipt":
      content = <ReceiptScreen ride={currentRide} onHome={() => { setCurrentRide(null); setDriverLocation(null); navigateScreen("home"); notify("You're all set. Thanks for riding with us!"); }} notify={notify} />;
      break;
    case "activity":
      content = <ActivityScreen token={auth.token} onNavigate={navigate} onBack={() => navigateScreen("home", { replace: true })} />;
      break;
    case "account":
      content = <AccountScreen profile={auth.profile} onSave={handleProfileSave} onLogout={handleLogout} onNavigate={navigate} onOpenLegal={openLegalPage} onBack={() => navigateScreen("home", { replace: true })} busy={profileBusy} />;
      break;
    default:
      content = <HomeScreen profile={auth.profile} onNavigate={navigate} onStartPlan={openPlan} setRideType={setSelectedRide} currentLocation={currentLocation} />;
  }

  return (
    <div className="app-shell">
      {siteHeader}
      <div hidden={Boolean(legalPage)}>{content}</div>
      {legalPage && <LegalPage type={legalPage} onBack={returnFromLegal} onSwitch={(type) => openLegalPage(type, { replace: true })} />}
      <Toast message={toastMessage} onClose={() => setToastMessage("")} />
    </div>
  );
}
