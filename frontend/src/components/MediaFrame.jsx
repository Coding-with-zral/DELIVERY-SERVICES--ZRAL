import React from "react";
import { useState } from "react";
import { Package } from "lucide-react";

export default function MediaFrame({ src, alt, fallbackTitle }) {
  const [failed, setFailed] = useState(false);

  return (
    <div className="media-frame">
      {src && !failed ? (
        <img
          src={src}
          alt={alt}
          referrerPolicy="no-referrer"
          loading="lazy"
          onError={() => setFailed(true)}
        />
      ) : (
        <div className="media-fallback">
          <Package size={24} aria-hidden="true" />
          <span>{fallbackTitle || alt}</span>
        </div>
      )}
    </div>
  );
}
