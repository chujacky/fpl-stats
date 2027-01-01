import Link from "next/link";
import styles from "./SiteNavigation.module.css";

const NAV_LINKS = [
    { href: "/", label: "Players" },
    { href: "/compare", label: "Compare" },
    { href: "/price-tracker", label: "Prices" },
];

export default function SiteNavigation() {
    return (
        <header className={styles.siteNav}>
            <div className={styles.siteNavInner}>
                <Link href="/" className={styles.siteNavBrand}>FPL dashboard</Link>
                <nav className={styles.siteNavLinks} aria-label="Main navigation">
                    {NAV_LINKS.map(({ href, label }) => (
                        <Link key={href} href={href} className={styles.siteNavLink}>
                            {label}
                        </Link>
                    ))}
                </nav>
            </div>
        </header>
    );
}
