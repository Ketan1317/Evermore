import React from "react";
import { useTheme } from "../context/theme-context";

interface BrandLogoProps {
  variant?: "full" | "mark";
  size?: "sm" | "md" | "lg" | "xl";
  className?: string;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({
  variant = "full",
  size = "md",
  className = "",
}) => {
  const { theme } = useTheme();

  if (variant === "mark") {
    const markSize =
      size === "sm"
        ? "h-7 w-7"
        : size === "lg"
        ? "h-10 w-10"
        : size === "xl"
        ? "h-12 w-12"
        : "h-8 w-8";
    return (
      <img
        src="/logo-mark.png"
        alt="Evermore"
        className={`${markSize} object-contain shrink-0 select-none ${className}`}
      />
    );
  }

  const fullHeight =
    size === "sm"
      ? "h-6 sm:h-7"
      : size === "lg"
      ? "h-10 sm:h-11"
      : size === "xl"
      ? "h-12 sm:h-14"
      : "h-8";

  return (
    <img
      src={theme === "light" ? "/logo-light.png" : "/logo-dark.png"}
      alt="Evermore"
      className={`${fullHeight} w-auto object-contain shrink-0 select-none ${className}`}
    />
  );
};
