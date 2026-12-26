import { Link } from 'react-router-dom';

interface LogoProps {
  theme?: 'dark' | 'light';
  onNavigate?: () => void;
}

export function Logo({ theme = 'dark', onNavigate }: LogoProps) {
  return (
    <Link to="/" className={`logo logo--${theme}`} onClick={onNavigate}>
      <span className="logo__mark">
        <img src="/brand/reloop-mark.webp" alt="" width="48" height="44" />
      </span>
      <span className="logo__text">
        <span className="logo__name">
          ReLoop <span>Tech</span>
        </span>
        <span className="logo__tagline">Sustainable device repair</span>
      </span>
    </Link>
  );
}
