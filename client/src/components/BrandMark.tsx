/** The app mark: RSS arcs on feed orange. */
export function BrandMark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" style={{ display: 'block', flex: 'none' }}>
      <rect width="32" height="32" rx="9" fill="var(--mantine-color-beacon-6)" />
      <circle cx="10" cy="22" r="2.6" fill="#fff" />
      <path d="M8 14.5a9.5 9.5 0 0 1 9.5 9.5" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
      <path d="M8 8a16 16 0 0 1 16 16" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}
