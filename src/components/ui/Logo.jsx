import Link from "next/link";
import styles from "./Logo.module.css";

/**
 * AIET Bus Tracking brand lockup.
 * variant: "light" (for light backgrounds) | "dark" (for navy backgrounds)
 */
export default function Logo({ variant = "light", size = "md", href = "/", sub = false }) {
  const className = [
    styles.logo,
    variant === "dark" ? styles.dark : styles.light,
    size === "sm" ? styles.sm : "",
  ]
    .filter(Boolean)
    .join(" ");

  const inner = (
    <>
      <span className={styles.mark} aria-hidden="true">
        {/* eslint-disable-next-line @next/next/no-img-element -- tiny local SVG, next/image adds no benefit */}
        <img src="/openmoji/1F68C.svg" alt="" width="24" height="24" />
        <span className={styles.dot} />
      </span>
      <span className={styles.text}>
        <span className={styles.name}>
          AIET <span className={styles.nameSoft}>Bus Tracking</span>
        </span>
        {sub ? <span className={styles.sub}>Live college bus tracker</span> : null}
      </span>
    </>
  );

  if (href) {
    return (
      <Link href={href} className={className} aria-label="AIET Bus Tracking — home">
        {inner}
      </Link>
    );
  }
  return <span className={className}>{inner}</span>;
}
