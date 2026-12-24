import Link from "next/link";
import { ArrowLeft, Compass } from "lucide-react";

export default function NotFound() {
  return (
    <div className="page-shell">
      <div className="container-page">
        <div className="notfound-card rise">
          <span className="hero-badge-icon" aria-hidden="true" style={{ width: 46, height: 46 }}>
            <Compass size={24} />
          </span>
          <span className="eyebrow" style={{ marginTop: 18 }}>
            404 · Off the map
          </span>
          <h1>This street doesn&apos;t exist yet.</h1>
          <p>
            The page or business category you were looking for isn&apos;t here.
            Head back home and pick one of the 10 neighbourhood businesses to
            analyse.
          </p>
          <Link href="/" className="btn btn-primary">
            <ArrowLeft size={16} aria-hidden="true" />
            Back to MarketPlace AI
          </Link>
        </div>
      </div>
    </div>
  );
}
