import { Flame } from 'lucide-react';
import { Link } from 'react-router-dom';

export default function Logo({ light = false, to = '/', compact = false, ariaLabel }) {
  return (
    <Link to={to} className={`brand ${light ? 'brand-light' : ''} ${compact ? 'brand-compact' : ''}`} aria-label={ariaLabel || 'Smoke and Sizzle home'}>
      <span className="brand-mark" aria-hidden="true">
        <Flame size={compact ? 18 : 22} strokeWidth={2.4} />
      </span>
      {!compact ? (
        <span className="brand-text">
          <strong>Smoke &amp; Sizzle</strong>
          <small>A barbecue party</small>
        </span>
      ) : null}
    </Link>
  );
}
