import { Link, useLocation } from "react-router-dom";

const NAV_LINKS = [
  { label: "Projects", to: "/projects" },
  { label: "More Work", to: "/more-work" },
  { label: "About", to: "/about" },
];

export default function TopBar() {
  const { pathname } = useLocation();

  return (
    <header className="topbar">
      <div className="topbar-inner">
        <div className="topbar-start">
          {pathname.startsWith("/water") && (
            <Link to="/" className="topbar-back" aria-label="Back to the tree">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12H4m7-7l-7 7 7 7" /></svg>
            </Link>
          )}
          <Link to="/" className="topbar-logo">Alexander Liu</Link>
        </div>

        <nav className="topbar-nav">
          {NAV_LINKS.map(({ label, to }) => (
            <Link
              key={to}
              to={to}
              className={`topbar-link${pathname.startsWith(to) ? " topbar-link--active" : ""}`}
              aria-current={pathname.startsWith(to) ? "page" : undefined}
            >
              {label}
            </Link>
          ))}
        </nav>
      </div>
    </header>
  );
}
