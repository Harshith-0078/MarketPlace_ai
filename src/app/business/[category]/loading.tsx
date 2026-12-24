export default function BusinessLoading() {
  return (
    <div className="page-shell">
      <div className="container-page" aria-busy="true" aria-label="Loading business assessment">
        <div className="skeleton" style={{ height: 18, width: 190 }} />
        <div
          className="skeleton"
          style={{ height: 270, borderRadius: 28, marginTop: 18 }}
        />
        <div className="metric-grid">
          {[0, 1, 2, 3].map((index) => (
            <div
              key={index}
              className="skeleton"
              style={{ height: 118, borderRadius: 18 }}
            />
          ))}
        </div>
        <div
          className="skeleton"
          style={{ height: 190, borderRadius: 22, marginTop: 20 }}
        />
        <div className="assess-layout">
          <div style={{ display: "grid", gap: 20 }}>
            <div className="skeleton" style={{ height: 420, borderRadius: 22 }} />
            <div className="skeleton" style={{ height: 460, borderRadius: 22 }} />
          </div>
          <div style={{ display: "grid", gap: 16 }}>
            <div className="skeleton" style={{ height: 430, borderRadius: 22 }} />
            <div className="skeleton" style={{ height: 320, borderRadius: 22 }} />
          </div>
        </div>
      </div>
    </div>
  );
}
