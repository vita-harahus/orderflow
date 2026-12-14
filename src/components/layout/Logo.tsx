export function LogoMark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden>
      <rect width="32" height="32" rx="8" fill="#1F4BFF" />
      <path d="M9 11h9a5 5 0 0 1 0 10H9" stroke="#fff" strokeWidth="2.6" fill="none" strokeLinecap="round" />
      <circle cx="9" cy="11" r="2.2" fill="#fff" />
      <path d="M14 16h9" stroke="#9DB2FF" strokeWidth="2.6" strokeLinecap="round" />
    </svg>
  )
}

export function Logo() {
  return (
    <span className="inline-flex items-center gap-2">
      <LogoMark />
      <span className="text-[16px] font-semibold tracking-[-0.02em]">OrderFlow</span>
    </span>
  )
}
