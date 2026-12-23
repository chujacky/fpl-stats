import Link from "next/link";

const NAV_LINKS = [
    { href: "/", label: "Players" },
    { href: "/compare", label: "Compare" },
    { href: "/price-tracker", label: "Prices" },
];

export default function SiteNavigation() {
    return (
        <header className="site-nav">
            <div className="site-nav-inner">
                <Link href="/" className="site-nav-brand">FPL dashboard</Link>
                <nav className="site-nav-links" aria-label="Main navigation">
                    {NAV_LINKS.map(({ href, label }) => (
                        <Link key={href} href={href} className="site-nav-link">
                            {label}
                        </Link>
                    ))}
                </nav>
            </div>
        </header>
    );
}
