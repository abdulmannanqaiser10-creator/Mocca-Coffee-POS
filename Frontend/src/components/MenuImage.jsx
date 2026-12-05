import { useEffect, useState } from 'react';

const FALLBACK =
  'https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?w=600&h=400&fit=crop&auto=format&q=80';

function normalizeUrl(url) {
  if (!url) return FALLBACK;
  return String(url).replace(/&sig=[^&]*/g, '');
}

/** Reliable menu photo with fallback when remote URL fails. */
export default function MenuImage({ src, alt = '', className = '', style }) {
  const [current, setCurrent] = useState(() => normalizeUrl(src));
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setCurrent(normalizeUrl(src));
    setFailed(false);
  }, [src]);

  return (
    <img
      className={className}
      style={style}
      src={failed ? FALLBACK : current}
      alt={alt}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => {
        if (!failed && current !== FALLBACK) {
          setFailed(true);
          setCurrent(FALLBACK);
        }
      }}
    />
  );
}

export { FALLBACK, normalizeUrl };
