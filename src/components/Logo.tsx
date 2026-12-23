import { Link } from 'react-router-dom';

interface LogoProps {
  theme?: 'dark' | 'light';
}

export function Logo({ theme = 'dark' }: LogoProps) {
  return (
    <Link to="/" className={`logo logo--${theme}`}>
      <span className="logo__mark">
        <img src="/brand/reloop-mark.png" alt="" width="48" height="44" />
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
