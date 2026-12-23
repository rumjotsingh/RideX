export function VehicleIcon({ type, className = "" }) {
  if (type === "bike") {
    return (
      <svg className={className} viewBox="0 0 80 54" aria-hidden="true">
        <circle cx="18" cy="38" r="11" fill="none" stroke="currentColor" strokeWidth="4" />
        <circle cx="61" cy="38" r="11" fill="none" stroke="currentColor" strokeWidth="4" />
        <path d="M18 38 31 18h13l11 20H35l-8-13m16-7 9-5m1 5h8" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M32 13h8" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
      </svg>
    );
  }

  if (type === "auto") {
    return (
      <svg className={className} viewBox="0 0 80 54" aria-hidden="true">
        <path d="M12 21 21 9h30l12 12 7 4v14H9V25l3-4Z" fill="#c6f432" stroke="#10131a" strokeWidth="3" strokeLinejoin="round" />
        <path d="M25 12v11h21V12" fill="#f1f3f6" stroke="#10131a" strokeWidth="2" />
        <circle cx="22" cy="39" r="6" fill="#10131a" />
        <circle cx="57" cy="39" r="6" fill="#10131a" />
      </svg>
    );
  }

  return (
    <svg className={className} viewBox="0 0 80 54" aria-hidden="true">
      <path d="m10 25 7-10h36l10 10 8 3v12H8V28l2-3Z" fill="#2f4bff" stroke="#10131a" strokeWidth="3" strokeLinejoin="round" />
      <path d="M23 17v9h17v-9m4 0v9h7l-8-9" fill="#f1f3f6" />
      <circle cx="23" cy="39" r="6" fill="#10131a" />
      <circle cx="57" cy="39" r="6" fill="#10131a" />
    </svg>
  );
}
