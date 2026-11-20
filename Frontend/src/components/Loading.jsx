export default function Loading({ label = 'Loading...', variant = 'default' }) {
  if (variant === 'skeleton') {
    return (
      <div className="skeleton-grid" aria-busy="true" aria-label={label}>
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="skeleton-card">
            <div className="skeleton-block image shimmer" />
            <div className="skeleton-block line shimmer" />
            <div className="skeleton-block line short shimmer" />
          </div>
        ))}
      </div>
    );
  }

  if (variant === 'pos') {
    return (
      <div className="pos-shell loading-shell">
        <div className="skeleton-block header shimmer" />
        <div className="pos-workspace">
          <div className="skeleton-grid pos-skeleton">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="skeleton-card">
                <div className="skeleton-block image shimmer" />
                <div className="skeleton-block line shimmer" />
              </div>
            ))}
          </div>
          <div className="skeleton-cart shimmer" />
        </div>
        <p className="loading-caption">{label}</p>
      </div>
    );
  }

  return (
    <div className="loading-block">
      <div className="spinner" />
      <p>{label}</p>
    </div>
  );
}
