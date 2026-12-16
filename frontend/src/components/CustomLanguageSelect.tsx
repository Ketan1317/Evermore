import React, { useState, useRef, useEffect } from "react";
import { ChevronDown, Check } from "lucide-react";

export interface LanguageOption {
  id: string;
  label: string;
  monacoLang: string;
}

interface CustomLanguageSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: LanguageOption[];
  className?: string;
  align?: "left" | "right";
  fullWidth?: boolean;
}

export const CustomLanguageSelect: React.FC<CustomLanguageSelectProps> = ({
  value,
  onChange,
  options,
  className = "",
  align = "right",
  fullWidth = false,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const selected = options.find((opt) => opt.id === value) || options[0];

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsOpen(false);
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  const getLangBadge = (id: string) => {
    switch (id) {
      case "python":
      case "py":
        return <span className="text-[#FBBF24] font-bold font-mono text-[11px]">PY</span>;
      case "javascript":
      case "js":
        return <span className="text-[#FBBF24] font-bold font-mono text-[11px]">JS</span>;
      case "typescript":
      case "ts":
        return <span className="text-[#4776F5] font-bold font-mono text-[11px]">TS</span>;
      case "java":
        return <span className="text-[#F87171] font-bold font-mono text-[11px]">JV</span>;
      case "cpp":
      case "c++":
        return <span className="text-[#4776F5] font-bold font-mono text-[11px]">C++</span>;
      case "c":
        return <span className="text-[#A1A1AA] font-bold font-mono text-[11px]">C</span>;
      case "go":
        return <span className="text-[#34D399] font-bold font-mono text-[11px]">GO</span>;
      default:
        return <span className="text-[#A1A1AA] font-bold font-mono text-[11px]">&lt;/&gt;</span>;
    }
  };

  return (
    <div className={`relative ${fullWidth ? "block w-full" : "inline-block"} text-left ${className}`} ref={containerRef}>
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-label="Select programming language"
        onClick={() => setIsOpen(!isOpen)}
        className={`${fullWidth ? "w-full justify-between" : ""} h-8 flex items-center gap-2 px-2.5 bg-[#181A20] hover:bg-[#1F222B] border border-[#2C303A] hover:border-[#4776F5]/50 rounded-lg text-xs font-medium text-[#F4F4F5] transition-all focus:outline-none focus:ring-1 focus:ring-[#4776F5]/50`}
      >
        <div className="flex items-center gap-1.5">
          <span className="w-5 h-5 rounded bg-[#1F222B] flex items-center justify-center">
            {getLangBadge(selected?.id || "")}
          </span>
          <span className="text-[#F4F4F5] font-medium">{selected?.label || "Select Language"}</span>
        </div>
        <ChevronDown
          className={`w-3.5 h-3.5 text-[#A1A1AA] transition-transform duration-200 ${
            isOpen ? "rotate-180 text-[#4776F5]" : ""
          }`}
        />
      </button>

      {isOpen && (
        <div
          role="listbox"
          className={`absolute ${align === "left" ? "left-0" : "right-0"} mt-1.5 w-48 rounded-lg bg-[#181A20] border border-[#2C303A] shadow-2xl shadow-black/60 py-1.5 z-50 animate-in fade-in zoom-in-95 duration-100`}
        >
          <div className="px-3 py-1 text-[10px] uppercase font-bold tracking-wider text-[#71717A] border-b border-[#2C303A] mb-1">
            Language
          </div>
          <div className="max-h-60 overflow-y-auto">
            {options.map((opt) => {
              const isCurrent = opt.id === value;
              return (
                <button
                  key={opt.id}
                  onClick={() => {
                    onChange(opt.id);
                    setIsOpen(false);
                  }}
                  className={`w-full flex items-center justify-between px-3 py-2 text-xs font-medium transition-colors ${
                    isCurrent
                      ? "bg-[#242B50] text-[#F4F4F5] border-l-2 border-[#4776F5]"
                      : "text-[#A1A1AA] hover:bg-[#1F222B] hover:text-[#F4F4F5]"
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <span className="w-5 h-5 rounded bg-[#101116] flex items-center justify-center border border-[#2C303A]">
                      {getLangBadge(opt.id)}
                    </span>
                    <span>{opt.label}</span>
                  </div>
                  {isCurrent && <Check className="w-3.5 h-3.5 text-[#4776F5]" />}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
