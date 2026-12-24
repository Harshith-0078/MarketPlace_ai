"use client";

import Link from "next/link";
import { useState } from "react";
import {
  ArrowRight,
  Layers,
  Menu,
  ShieldCheck,
  X,
} from "lucide-react";

const NAV_LINKS = [
  { href: "/#how-it-works", label: "How it works" },
  { href: "/#categories", label: "Business ideas" },
  { href: "/#trust", label: "Our approach" },
];

export function SiteHeader({ live }: { live: boolean }) {
  const [open, setOpen] = useState(false);

  return (
    <header className="site-header">
      <div className="container-page site-header-inner">
        <Link href="/" className="brand" aria-label="MarketPlace AI home">
          <span className="brand-mark" aria-hidden="true">
            <Layers size={21} strokeWidth={2.4} />
          </span>
          <span className="brand-word">
            MarketPlace
            <span className="brand-ai">AI</span>
          </span>
        </Link>

        <nav className="nav-links" aria-label="Primary">
          {NAV_LINKS.map((link) => (
            <Link key={link.href} href={link.href} className="nav-link">
              {link.label}
            </Link>
          ))}
        </nav>

        <div className="header-actions">
          <span className={`mode-pill ${live ? "" : "demo"}`}>
            <span className="dot" aria-hidden="true" />
            {live ? "Live data" : "Demo mode"}
          </span>
          <Link href="/#locate" className="btn btn-primary btn-sm header-cta">
            Check my area
            <ArrowRight size={15} aria-hidden="true" />
          </Link>
          <button
            type="button"
            className="mobile-nav-button"
            aria-label={open ? "Close menu" : "Open menu"}
            aria-expanded={open}
            aria-controls="mobile-menu"
            onClick={() => setOpen((value) => !value)}
          >
            {open ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </div>

      {open ? (
        <nav id="mobile-menu" className="mobile-menu" aria-label="Mobile">
          {NAV_LINKS.map((link) => (
            <Link key={link.href} href={link.href} onClick={() => setOpen(false)}>
              {link.label}
            </Link>
          ))}
          <Link href="/#locate" onClick={() => setOpen(false)}>
            Check a location
          </Link>
          <div className="mobile-menu-note">
            <ShieldCheck size={15} aria-hidden="true" />
            {live
              ? "Live address search and place counts are on."
              : "Demo mode uses curated Bengaluru sample data. No keys needed."}
          </div>
        </nav>
      ) : null}
    </header>
  );
}
