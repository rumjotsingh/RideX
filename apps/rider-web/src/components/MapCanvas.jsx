export function MapCanvas({ route = false, className = "" }) {
  return (
    <div className={`map-canvas ${className}`} aria-hidden="true">
      <svg viewBox="0 0 900 1100" preserveAspectRatio="xMidYMid slice">
        <rect width="900" height="1100" fill="#e9ece8" />
        <path d="M85 148h190v120H85zM630 570h235v170H630zM520 93h155v95H520zM120 790h230v120H120z" fill="#d2e4c9" />
        <path d="M-50 390 930 300M-40 690 960 620M190-40l80 1180M490-50l-25 1200M745-40l-50 1200M-50 145l1000 80M-50 900l1000-110" fill="none" stroke="#fff" strokeWidth="18" />
        <path d="M-50 510 950 430M365-80l-35 1250M-50 1020l1000-90" fill="none" stroke="#fff" strokeWidth="10" />
        <path d="M-65 850c150-120 210-130 360-60s200 120 320 60 180-130 350-100" fill="none" stroke="#bfd8ef" strokeWidth="52" />
        {route && (
          <path d="M165 760 165 490 370 455 370 260 735 225 735 120" fill="none" stroke="#2f4bff" strokeWidth="12" strokeLinecap="round" strokeLinejoin="round" />
        )}
        <circle cx="165" cy="760" r="16" fill="#10131a" stroke="#fff" strokeWidth="7" />
        <rect x="720" y="105" width="30" height="30" rx="4" fill="#2f4bff" stroke="#fff" strokeWidth="7" />
        {!route && (
          <>
            <circle cx="455" cy="480" r="82" fill="#2f4bff" opacity=".1" />
            <circle cx="455" cy="480" r="48" fill="#2f4bff" opacity=".15" />
            <circle cx="455" cy="480" r="15" fill="#2f4bff" stroke="#fff" strokeWidth="6" />
          </>
        )}
      </svg>
      <span className="map-label map-label-one">GREEN PARK</span>
      <span className="map-label map-label-two">SECTOR 12</span>
    </div>
  );
}
