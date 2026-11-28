/** Placeholder creature until the designer's art lands: a blob with eyes. */
export function Creature({ size = 160 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" className="creature-bob" aria-hidden>
      <ellipse cx="50" cy="92" rx="26" ry="5" fill="#000" opacity="0.1" />
      <path d="M50 12 C78 12 88 40 88 60 C88 80 72 88 50 88 C28 88 12 80 12 60 C12 40 22 12 50 12 Z" fill="#8bd3a0" />
      <circle cx="38" cy="50" r="9" fill="#fff" />
      <circle cx="62" cy="50" r="9" fill="#fff" />
      <circle cx="40" cy="52" r="4" fill="#1f1b16" />
      <circle cx="60" cy="52" r="4" fill="#1f1b16" />
      <path d="M42 68 Q50 74 58 68" stroke="#1f1b16" strokeWidth="3" fill="none" strokeLinecap="round" />
    </svg>
  );
}
