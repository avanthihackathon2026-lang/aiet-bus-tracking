"use client";

import { useState } from "react";
import { initials, isHttpUrl } from "@/lib/format";

/**
 * Circular avatar: shows the photo when it's a valid http(s) URL and loads,
 * otherwise falls back to initials. `size` = "sm" | "md" | "lg"; `tone` = "brand" | "navy".
 */
export default function Avatar({ name, photoUrl, size = "md", tone = "brand", className = "" }) {
  // Remember which URL failed so a new URL gets a fresh chance without an effect.
  const [failedUrl, setFailedUrl] = useState(null);

  const showImage = isHttpUrl(photoUrl) && failedUrl !== photoUrl;
  const sizeClass = size === "lg" ? "avatar-lg" : size === "sm" ? "avatar-sm" : "";
  const toneClass = tone === "navy" ? "avatar-navy" : "";

  return (
    <span className={`avatar ${sizeClass} ${toneClass} ${className}`.trim()} aria-hidden="true">
      {showImage ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={photoUrl}
          alt=""
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setFailedUrl(photoUrl)}
        />
      ) : (
        initials(name)
      )}
    </span>
  );
}
