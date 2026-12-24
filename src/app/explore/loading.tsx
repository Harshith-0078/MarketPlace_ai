export default function ExploreLoading() {
  return (
    <div className="page-shell">
      <div className="container-page" aria-busy="true" aria-label="Loading locality analysis">
        <div className="skeleton" style={{ height: 18, width: 170 }} />
        <div
          className="skeleton"
          style={{ height: 250, borderRadius: 26, marginTop: 18 }}
        />
        <div className="explore-layout" style={{ marginTop: 26 }}>
          <div style={{ display: "grid", gap: 14 }}>
            <div className="skeleton" style={{ height: 40, width: 380, maxWidth: "100%" }} />
            {[0, 1, 2, 3].map((index) => (
              <div
                key={index}
                className="skeleton"
                style={{ height: 196, borderRadius: 20 }}
              />
            ))}
          </div>
          <div style={{ display: "grid", gap: 16 }}>
            <div className="skeleton" style={{ height: 420, borderRadius: 22 }} />
            <div className="skeleton" style={{ height: 300, borderRadius: 22 }} />
          </div>
        </div>
      </div>
    </div>
  );
}
