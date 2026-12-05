/** Corner coffee-bean / leaf decorations (pointer-events none). */
export default function DecorLeaves({ className = '' }) {
  return (
    <div className={`pointer-events-none absolute inset-0 overflow-hidden ${className}`} aria-hidden>
      <img
        src="/digitalmenu/bean.svg"
        alt=""
        className="absolute -left-5 -top-3 h-24 w-24 rotate-[-18deg] opacity-45"
      />
      <img
        src="/digitalmenu/leaf.svg"
        alt=""
        className="absolute -right-3 top-6 h-20 w-20 rotate-[12deg] opacity-50"
      />
      <img
        src="/digitalmenu/leaf-2.svg"
        alt=""
        className="absolute bottom-14 left-2 h-16 w-16 rotate-[8deg] opacity-40"
      />
      <img
        src="/digitalmenu/bean.svg"
        alt=""
        className="absolute -bottom-2 right-6 h-14 w-14 rotate-[24deg] opacity-30"
      />
    </div>
  );
}
