export default function BrandLogo({
  className = '',
  size = 42,
  invert = false,
  showWordmark = false,
}) {
  return (
    <div className={`brand-logo ${invert ? 'invert' : ''} ${className}`.trim()}>
      <img
        src="/logo.png"
        alt="MOCCA"
        width={size}
        height={size}
        style={{ width: size, height: size }}
      />
      {showWordmark && <span className="brand-wordmark">MOCCA</span>}
    </div>
  );
}
