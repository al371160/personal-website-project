import { useLocation } from "react-router-dom";
import { BRANCHES } from "../data/sentence";

// Full-screen pages have no end to put a footer at; /hellorobo has its own look and contact links.
const NO_FOOTER = ["/", "/water", "/playground", "/hellorobo"];

const LINKS = [
  { label: "Email", href: `mailto:${BRANCHES.email.copies}` },
  { label: "LinkedIn", href: BRANCHES.linkedin.href },
  { label: "GitHub", href: BRANCHES.github.href },
  { label: "Résumé", href: BRANCHES.resume.href },
];

export default function Footer() {
  const { pathname } = useLocation();
  if (NO_FOOTER.includes(pathname.replace(/\/+$/, "") || "/")) return null;

  return (
    <footer className="footer">
      <span>© {new Date().getFullYear()} Alexander Liu</span>
      <nav className="footer-links" aria-label="Contact">
        {LINKS.map(({ label, href }) => (
          <a
            key={label}
            href={href}
            {...(href.startsWith("mailto:") ? {} : { target: "_blank", rel: "noreferrer" })}
          >
            {label}
          </a>
        ))}
      </nav>
    </footer>
  );
}
