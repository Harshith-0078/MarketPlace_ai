import Link from "next/link";
import { ArrowRight, Layers, ShieldCheck } from "lucide-react";

const IDEAS = [
  { slug: "grocery", label: "Grocery / Kirana" },
  { slug: "cafe", label: "Café" },
  { slug: "tea-snacks", label: "Tea & Snacks" },
  { slug: "pharmacy", label: "Pharmacy" },
  { slug: "salon", label: "Salon" },
  { slug: "gym", label: "Gym" },
];

export function SiteFooter({ live }: { live: boolean }) {
  return (
    <footer className="site-footer">
      <div className="container-page">
        <div className="footer-grid">
          <div>
            <Link href="/" className="brand" aria-label="MarketPlace AI home">
              <span className="brand-mark" aria-hidden="true">
                <Layers size={21} strokeWidth={2.4} />
              </span>
              <span className="brand-word">
                MarketPlace
                <span className="brand-ai">AI</span>
              </span>
            </Link>
            <p className="footer-copy">
              Location intelligence for small businesses. Pick a corner, see
              which neighbourhood businesses fit, and stress-test the numbers
              before you sign a lease.
            </p>
            <p className="footer-badges">
              <span>10 categories</span>
              <span>{live ? "Live Geoapify data" : "Demo mode available"}</span>
              <span>No sign-up</span>
            </p>
          </div>

          <div>
            <h3 className="footer-heading">Popular ideas</h3>
            <ul className="footer-links">
              {IDEAS.map((idea) => (
                <li key={idea.slug}>
                  <Link href={`/?category=${idea.slug}#locate`}>
                    {idea.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h3 className="footer-heading">Good to know</h3>
            <ul className="footer-notes">
              <li>
                <ShieldCheck size={15} aria-hidden="true" />
                Scores come from a transparent, deterministic model — not a
                black-box guess.
              </li>
              <li>
                <ShieldCheck size={15} aria-hidden="true" />
                Rent, population and spending indices are planning estimates.
                Always validate on the ground.
              </li>
              <li>
                <ShieldCheck size={15} aria-hidden="true" />
                Nothing here is financial advice or a guarantee of returns.
              </li>
            </ul>
            <Link href="/#how-it-works" className="footer-cta">
              See how scoring works
              <ArrowRight size={14} aria-hidden="true" />
            </Link>
          </div>
        </div>

        <div className="footer-note">
          <p>
            MarketPlace AI is an independent planning tool and is not
            affiliated with any government body or payments authority. Map
            tiles and place data, when enabled, are provided by Geoapify and
            OpenStreetMap contributors; otherwise maps use OpenStreetMap tiles
            and the app runs on a curated demo dataset. Business benchmarks are
            illustrative assumptions for Indian neighbourhood businesses and
            should be checked with local quotes.
          </p>
          <p className="footer-meta">
            © {new Date().getFullYear()} MarketPlace AI · Built for
            entrepreneurs who do their homework.
          </p>
        </div>
      </div>
    </footer>
  );
}
