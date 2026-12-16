import React, { useState } from "react";

interface UserAvatarProps {
  src?: string | null;
  username?: string | null;
  alt?: string;
  className?: string;
  imgClassName?: string;
  fallbackClassName?: string;
}

/**
 * Renders user avatar with `referrerPolicy="no-referrer"` so Google/GitHub OAuth
 * profile pictures load reliably on localhost without CDN hotlink 429/403 blocks,
 * and falls back cleanly to user initials if the image fails to load.
 */
export const UserAvatar: React.FC<UserAvatarProps> = ({
  src,
  username,
  alt,
  className = "h-8 w-8 rounded-md bg-[#1F222B] text-[#4776F5] font-bold flex items-center justify-center shrink-0 text-xs overflow-hidden",
  imgClassName = "h-full w-full object-cover",
  fallbackClassName = "",
}) => {
  const [failedSource, setFailedSource] = useState<string | null>(null);

  const initials = (username || alt || "EV").slice(0, 2).toUpperCase();
  const validSrc = typeof src === "string" && src.trim().length > 0 && src !== failedSource;

  return (
    <div className={className}>
      {validSrc ? (
        <img
          src={src}
          alt={alt || username || "User avatar"}
          referrerPolicy="no-referrer"
          onError={() => setFailedSource(src)}
          className={imgClassName}
        />
      ) : (
        <span className={fallbackClassName}>{initials}</span>
      )}
    </div>
  );
};
