import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Menu, Search, ShoppingBag, X } from 'lucide-react';
import { useCartStore } from '../store/cartStore';

export default function MoccaHeader({
  variant = 'default', // default | checkout | close
  onClose,
  showSearch = true,
  onSearchClick,
  onMenuClick,
}) {
  const navigate = useNavigate();
  const items = useCartStore((s) => s.items);
  const bump = useCartStore((s) => s.bump);
  const count = items.reduce((sum, l) => sum + l.quantity, 0);

  if (variant === 'close') {
    return (
      <header className="sticky top-0 z-30 flex items-center justify-between bg-[#fbf1e6]/95 px-4 py-3 backdrop-blur-md">
        <Link to="/" className="mocca-logo mocca-focus" aria-label="MOCCA home">
          MOCCA
        </Link>
        <button
          type="button"
          className="mocca-focus flex h-11 w-11 items-center justify-center rounded-full text-mocca-ink"
          aria-label="Close"
          onClick={onClose || (() => navigate(-1))}
        >
          <X size={22} />
        </button>
      </header>
    );
  }

  if (variant === 'checkout') {
    return (
      <header className="sticky top-0 z-30 grid grid-cols-3 items-center bg-[#fbf1e6]/95 px-3 py-3 backdrop-blur-md">
        <button
          type="button"
          className="mocca-focus justify-self-start rounded-full p-2 text-mocca-ink"
          aria-label="Go back"
          onClick={() => navigate(-1)}
        >
          <ArrowLeft size={22} />
        </button>
        <Link to="/" className="mocca-logo justify-self-center text-center mocca-focus">
          MOCCA
        </Link>
        <div className="flex items-center justify-end gap-1">
          <Link to="/cart" className="mocca-focus relative rounded-full p-2" aria-label="Cart">
            <ShoppingBag size={20} />
            {count > 0 && (
              <span className="absolute right-0 top-0 flex h-4 min-w-4 items-center justify-center rounded-full bg-mocca-primary px-1 text-[10px] font-bold text-white">
                {count}
              </span>
            )}
          </Link>
          <button
            type="button"
            className="mocca-focus rounded-full p-2"
            aria-label="Menu"
            onClick={onMenuClick || (() => navigate('/menu'))}
          >
            <Menu size={20} />
          </button>
        </div>
      </header>
    );
  }

  return (
    <header className="sticky top-0 z-30 flex items-center justify-between bg-[#fbf1e6]/95 px-4 py-3 backdrop-blur-md">
      <Link to="/" className="mocca-logo mocca-focus" aria-label="MOCCA home">
        MOCCA
      </Link>
      <div className="flex items-center gap-1 text-mocca-ink">
        {showSearch && (
          <button
            type="button"
            className="mocca-focus rounded-full p-2"
            aria-label="Search"
            onClick={onSearchClick || (() => navigate('/menu?focus=search'))}
          >
            <Search size={20} />
          </button>
        )}
        <Link to="/cart" className="mocca-focus relative rounded-full p-2" aria-label="Cart">
          <ShoppingBag size={20} className={bump ? 'mocca-badge-bump' : ''} />
          {count > 0 && (
            <span
              key={bump}
              className={`absolute right-0 top-0 flex h-4 min-w-4 items-center justify-center rounded-full bg-mocca-primary px-1 text-[10px] font-bold text-white ${
                bump ? 'mocca-badge-bump' : ''
              }`}
            >
              {count}
            </span>
          )}
        </Link>
        <button
          type="button"
          className="mocca-focus rounded-full p-2"
          aria-label="Open menu"
          onClick={onMenuClick || (() => navigate('/menu'))}
        >
          <Menu size={20} />
        </button>
      </div>
    </header>
  );
}
