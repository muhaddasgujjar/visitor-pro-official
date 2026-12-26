export function Logo({ size = 36, onBlue = false }: { size?: number; onBlue?: boolean }) {
  return (
    <span aria-hidden className={`flex flex-none items-center justify-center ${onBlue ? 'bg-white text-primary' : 'bg-linear-to-br from-[#4C7DFF] to-primary-dark text-white shadow-primary'}`} style={{ width: size, height: size, borderRadius: size * 0.32 }}>
      <svg width={size * 0.55} height={size * 0.55} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 3l7 3v5c0 4.5-3 8.3-7 10-4-1.7-7-5.5-7-10V6l7-3z" />
        <path d="M9 12l2 2 4-4" />
      </svg>
    </span>
  );
}
