import { lazy, Suspense } from "react";

const RideMap = lazy(() =>
  import("./RideMap.jsx").then((module) => ({ default: module.RideMap }))
);

export function LazyRideMap({ className = "", ...props }) {
  return (
    <Suspense
      fallback={
        <div className={`ridex-map ${className}`}>
          <div className="ridex-map-loading" role="status">Loading map…</div>
        </div>
      }
    >
      <RideMap className={className} {...props} />
    </Suspense>
  );
}
