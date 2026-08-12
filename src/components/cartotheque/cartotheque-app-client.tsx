"use client";

import dynamic from "next/dynamic";

const CartothequeApp = dynamic(
  () =>
    import("@/components/cartotheque/cartotheque-app").then(
      (m) => m.CartothequeApp
    ),
  {
    ssr: false,
    loading: () => (
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          height: "100vh",
          width: "100vw",
          background: "#f8fafc",
          fontFamily: "system-ui, sans-serif",
          color: "#64748b",
          fontSize: "14px",
        }}
      >
        <div style={{ textAlign: "center" }}>
          <div
            style={{
              width: "32px",
              height: "32px",
              border: "3px solid #e2e8f0",
              borderTopColor: "#047857",
              borderRadius: "50%",
              margin: "0 auto 12px",
              animation: "carto-spin 1s linear infinite",
            }}
          />
          Initialisation de la cartographie…
          <style>{`@keyframes carto-spin { to { transform: rotate(360deg) } }`}</style>
        </div>
      </div>
    ),
  }
);

export default function CartothequeAppClient() {
  return <CartothequeApp />;
}
