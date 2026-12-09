// Pièces de marque de Mello (DA « Signal ») : le « m » dans son cadre, les cases d'icônes carrées.
export function MelloLogo({ size = 30 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 46 46" aria-label="Mello" role="img" className="shrink-0">
      <rect x="1" y="1" width="44" height="44" rx="7" fill="none" stroke="var(--sg-acc, #B6F36A)" strokeWidth="1.8" />
      <path d="M12 33V21a5.5 5.5 0 0 1 11 0v12M23 21a5.5 5.5 0 0 1 11 0v12" fill="none" stroke="var(--sg-acc, #B6F36A)" strokeWidth="3.2" strokeLinecap="round" />
    </svg>
  );
}

/** Case d'icône carrée ; allumée (on) : fond citron, icône noire. */
export function IconBox({ size = 32, on = false, tone = "var(--sg-hi)", g, children }: { size?: number; on?: boolean; tone?: string; g?: string; children: React.ReactNode }) {
  return (
    <span className="sg-ibox" data-on={on} data-g={g} style={{ width: size, height: size, color: on ? undefined : tone }}>
      {children}
    </span>
  );
}

export const PaperPlane = ({ size = 16 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
    <path fill="currentColor" d="M20.6 4.2c.5-.2 1 .2.9.8l-2.9 14c-.1.6-.8.9-1.3.5l-4.4-3.3-2.2 2.1c-.3.3-.8.1-.8-.3v-3.2l7.4-6.8c.2-.2-.1-.5-.3-.3L7.8 13.4l-4.1-1.3c-.6-.2-.6-1 0-1.2z" />
  </svg>
);

export function DiscordLogo() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className="size-5 fill-current">
      <path d="M20.32 4.37a19.8 19.8 0 0 0-4.89-1.52.07.07 0 0 0-.08.04c-.21.38-.45.87-.61 1.25a18.3 18.3 0 0 0-5.49 0 12.6 12.6 0 0 0-.62-1.25.08.08 0 0 0-.08-.04 19.7 19.7 0 0 0-4.89 1.52.07.07 0 0 0-.03.03C.53 9.05-.32 13.58.1 18.06a.08.08 0 0 0 .03.06 19.9 19.9 0 0 0 5.99 3.03.08.08 0 0 0 .08-.03c.46-.63.87-1.3 1.23-1.99a.08.08 0 0 0-.04-.11 13.1 13.1 0 0 1-1.870-.89.08.08 0 0 1 0-.13l.37-.29a.07.07 0 0 1 .08-.01c3.93 1.79 8.18 1.79 12.06 0a.07.07 0 0 1 .08.01l.37.29a.08.08 0 0 1 0 .13c-.6.35-1.22.64-1.87.89a.08.08 0 0 0-.04.11c.36.7.77 1.36 1.23 1.99a.08.08 0 0 0 .08.03 19.8 19.8 0 0 0 6-3.03.08.08 0 0 0 .03-.06c.5-5.18-.84-9.67-3.55-13.66a.06.06 0 0 0-.03-.03zM8.02 15.33c-1.18 0-2.16-1.08-2.16-2.42s.96-2.42 2.16-2.42c1.21 0 2.18 1.1 2.16 2.420 0 1.34-.96 2.42-2.16 2.42zm7.97 0c-1.18 0-2.16-1.08-2.16-2.42s.96-2.42 2.16-2.42c1.21 0 2.18 1.1 2.16 2.42 0 1.34-.95 2.42-2.16 2.42z" />
    </svg>
  );
}
