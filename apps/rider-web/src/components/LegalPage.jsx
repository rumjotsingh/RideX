import { useEffect, useRef } from "react";

const POLICIES = {
  terms: {
    label: "TERMS OF USE",
    title: "Clear terms.\nBetter rides.",
    intro: "These terms explain how the RideX rider app works and what to expect when you use it.",
    sections: [
      {
        title: "Using RideX",
        paragraphs: [
          "RideX lets you explore a rider experience, manage a profile and preview the steps in a city ride. Use the app lawfully and provide accurate information when creating or updating your profile.",
          "You are responsible for keeping access to your phone and verification codes private. Tell us if you believe someone else has accessed your account."
        ]
      },
      {
        title: "Your account",
        paragraphs: [
          "We use a one-time passcode sent to your mobile number to sign you in. Your session may remain active for up to seven days, unless you log out or the session is ended earlier.",
          "Profile details such as your name and email are optional. Your verified phone number is linked to your account and cannot currently be changed in the profile screen."
        ]
      },
      {
        title: "Ride requests and availability",
        paragraphs: [
          "Ride options, pickup and drop-off details, driver information, arrival times and trip progress shown in this prototype are examples for demonstration. They do not create a real booking or guarantee a ride.",
          "A production RideX service may have different availability, cancellation rules and ride terms. Those details should be shown for confirmation before a real ride is requested."
        ]
      },
      {
        title: "Prices and payment",
        paragraphs: [
          "Fares and fare breakdowns in the demo are illustrative only. No payment is processed by this prototype, and selecting a payment option does not charge you."
        ]
      },
      {
        title: "Safety features",
        paragraphs: [
          "The demo includes visual previews for sharing a trip and an SOS control. These controls are not connected to emergency services, a live trip, or a real driver. Do not rely on them for emergency assistance."
        ]
      },
      {
        title: "Acceptable use",
        paragraphs: [
          "Do not misuse the app, interfere with its operation, attempt to access another person's account, or use demo information to contact or impersonate a person."
        ]
      },
      {
        title: "Changes and availability",
        paragraphs: [
          "RideX may change or remove demo features as the product develops. We will update this page when these terms materially change."
        ]
      },
      {
        title: "Questions",
        paragraphs: [
          "For questions about these terms, contact the RideX team through the support channel provided with your deployment."
        ]
      }
    ]
  },
  privacy: {
    label: "PRIVACY",
    title: "Your details.\nYour choice.",
    intro: "Here is what the current RideX rider demo handles when you sign in and use the app.",
    sections: [
      {
        title: "Information you provide",
        paragraphs: [
          "When you sign in, RideX uses your mobile number to send and verify a one-time passcode. You may add a first name, last name and email address to your profile.",
          "Destination text and ride choices are used in the on-screen demo. This version does not request device location or create a real ride."
        ]
      },
      {
        title: "How information is used",
        paragraphs: [
          "We use account details to authenticate you, show and update your profile, and keep the demo working. We do not use this prototype to send marketing messages."
        ]
      },
      {
        title: "Storage and retention",
        paragraphs: [
          "Profile records are stored by the user service in MongoDB. Authentication sessions are stored in Redis and are designed to expire after seven days. Verification codes expire after five minutes.",
          "The browser stores your bearer session in local storage so you can stay signed in after a refresh. Log out to remove it from this browser and end the server session. This prototype does not yet provide an in-app account deletion flow."
        ]
      },
      {
        title: "Sharing",
        paragraphs: [
          "We do not sell your personal information. The demo passes account data between the rider app, API gateway and user service, and stores it in the configured project databases. No live driver or payment provider is connected."
        ]
      },
      {
        title: "Development build notice",
        paragraphs: [
          "For local development, the authentication API returns the one-time code in its response and the gateway writes it to its console. Do not use real or sensitive account details with a publicly exposed development deployment."
        ]
      },
      {
        title: "Security",
        paragraphs: [
          "We use bearer sessions and server-side session expiry, but no internet service can promise perfect security. Use the app only over a trusted connection and keep access to your device private."
        ]
      },
      {
        title: "Your choices",
        paragraphs: [
          "You can edit your name and email from Account, or log out to end the current session. For a request about stored profile information, contact the RideX team through the support channel provided with your deployment."
        ]
      },
      {
        title: "Updates",
        paragraphs: [
          "This notice describes the current demo and may change as RideX features and data practices evolve. We will update this page when the notice changes."
        ]
      }
    ]
  }
};

export function LegalPage({ type, onBack, onSwitch }) {
  const policy = POLICIES[type] || POLICIES.terms;
  const isPrivacy = type === "privacy";
  const pageRef = useRef(null);

  useEffect(() => {
    if (pageRef.current) {
      pageRef.current.scrollTop = 0;
    }
  }, [type]);

  return (
    <main className="legal-page" ref={pageRef}>
      <header className="legal-header">
        <button className="round-button" onClick={onBack} aria-label="Go back to RideX"><span aria-hidden="true">←</span></button>
        <span className="legal-back-label">Back to RideX</span>
        <span className="brand">Ride<span>X</span></span>
      </header>

      <div className="legal-content">
        <section className={`legal-hero ${isPrivacy ? "legal-hero-privacy" : ""}`}>
          <div className="legal-orbit" aria-hidden="true"><span>{isPrivacy ? "✳" : "↗"}</span></div>
          <p className="eyebrow">{policy.label} <span>·</span> RIDEX RIDER</p>
          <h1>{policy.title.split("\n").map((line) => <span key={line}>{line}</span>)}</h1>
          <p className="legal-intro-copy">{policy.intro}</p>
          <p className="legal-updated">Last updated · December 2026</p>
        </section>

        <div className="legal-layout">
          <nav className="legal-toc" aria-label="On this page">
            <p>ON THIS PAGE</p>
            {policy.sections.map((section, index) => (
              <a href={`#${type}-${index + 1}`} key={section.title}>
                <span>{String(index + 1).padStart(2, "0")}</span>{section.title}
              </a>
            ))}
          </nav>

          <article className="legal-copy">
            {policy.sections.map((section, index) => (
              <section className="legal-section" id={`${type}-${index + 1}`} key={section.title}>
                <span className="legal-section-number">{String(index + 1).padStart(2, "0")}</span>
                <div>
                  <h2>{section.title}</h2>
                  {section.paragraphs.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
                </div>
              </section>
            ))}
          </article>
        </div>

        <aside className="legal-demo-note">
          <span className="legal-note-mark">i</span>
          <p><strong>A note about this build</strong><br />RideX is currently a product demo. These pages describe the prototype and should be reviewed and adapted for your region before a public launch.</p>
        </aside>

        <footer className="legal-footer">
          <span>Ride<span>X</span> · Your city, one tap away.</span>
          <div>
            <button className={!isPrivacy ? "legal-switch-active" : ""} onClick={() => onSwitch("terms")}>Terms</button>
            <button className={isPrivacy ? "legal-switch-active" : ""} onClick={() => onSwitch("privacy")}>Privacy</button>
          </div>
        </footer>
      </div>
    </main>
  );
}

