import React, { useState } from "react";
import {
  X,
  Palette,
  Sliders,
  Type,
  Check,
  Search,
  Sparkles,
} from "lucide-react";
import {
  EDITOR_THEMES,
  type EditorPreferences,
  savePreferences,
} from "../utils/editorThemes";
import { Modal } from "./Modal";

interface EditorPreferencesModalProps {
  isOpen: boolean;
  onClose: () => void;
  preferences: EditorPreferences;
  onPreferencesChange: (newPrefs: EditorPreferences) => void;
}

export const EditorPreferencesModal: React.FC<EditorPreferencesModalProps> = ({
  isOpen,
  onClose,
  preferences,
  onPreferencesChange,
}) => {
  const [activeTab, setActiveTab] = useState<"themes" | "settings">("themes");
  const [themeSearch, setThemeSearch] = useState("");
  const [themeFilter, setThemeFilter] = useState<"all" | "dark" | "light">("all");

  if (!isOpen) return null;

  const handleUpdate = (partial: Partial<EditorPreferences>) => {
    const updated = savePreferences(partial);
    onPreferencesChange(updated);
  };

  const filteredThemes = EDITOR_THEMES.filter((theme) => {
    const matchesSearch =
      theme.name.toLowerCase().includes(themeSearch.toLowerCase()) ||
      theme.id.toLowerCase().includes(themeSearch.toLowerCase());
    const matchesFilter =
      themeFilter === "all" ? true : theme.type === themeFilter;
    return matchesSearch && matchesFilter;
  });

  return (
    <Modal isOpen={isOpen} onClose={onClose} ariaLabel="Editor Configuration" maxWidthClass="max-w-2xl">
      <div className="bg-[#181A20] border border-[#2C303A] rounded-xl w-full shadow-2xl flex flex-col overflow-hidden max-h-[85vh] select-none">
        {/* Modal Header */}
        <div className="h-12 px-5 border-b border-[#2C303A] flex items-center justify-between bg-[#101116]">
          <div className="flex items-center gap-2.5">
            <Sparkles className="w-4 h-4 text-[#4776F5]" />
            <div>
              <h3 className="font-semibold text-xs text-[#F4F4F5]">Editor Configuration</h3>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex bg-[#0D0E12] p-0.5 rounded-md border border-[#2C303A] text-xs">
              <button
                onClick={() => setActiveTab("themes")}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium transition ${
                  activeTab === "themes"
                    ? "bg-[#242B50] text-[#F4F4F5] font-semibold"
                    : "text-[#A1A1AA] hover:text-[#F4F4F5]"
                }`}
              >
                <Palette className="w-3.5 h-3.5 text-[#4776F5]" />
                <span>Themes</span>
              </button>
              <button
                onClick={() => setActiveTab("settings")}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium transition ${
                  activeTab === "settings"
                    ? "bg-[#242B50] text-[#F4F4F5] font-semibold"
                    : "text-[#A1A1AA] hover:text-[#F4F4F5]"
                }`}
              >
                <Sliders className="w-3.5 h-3.5 text-[#4776F5]" />
                <span>Preferences</span>
              </button>
            </div>

            <button
              onClick={onClose}
              aria-label="Close editor configuration"
              className="text-[#A1A1AA] hover:text-[#F4F4F5] p-1 rounded transition"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div className="p-5 overflow-y-auto flex-1 dark-scroll">
          {activeTab === "themes" ? (
            <div className="space-y-4">
              {/* Search & Filter Bar */}
              <div className="flex items-center gap-2.5">
                <div className="relative flex-1">
                  <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#71717A]" />
                  <input
                    type="text"
                    placeholder="Search themes (Dracula, Nord, Tokyo Night)..."
                    value={themeSearch}
                    onChange={(e) => setThemeSearch(e.target.value)}
                    className="w-full pl-9 pr-3 py-1.5 bg-[#0D0E12] border border-[#2C303A] rounded-md text-xs text-[#F4F4F5] placeholder-[#71717A] focus:outline-none focus:border-[#4776F5]"
                  />
                </div>

                <div className="flex bg-[#0D0E12] p-0.5 rounded-md border border-[#2C303A] text-[11px]">
                  {(["all", "dark", "light"] as const).map((mode) => (
                    <button
                      key={mode}
                      onClick={() => setThemeFilter(mode)}
                      className={`px-2.5 py-1 rounded capitalize font-medium transition ${
                        themeFilter === mode
                          ? "bg-[#242B50] text-[#F4F4F5]"
                          : "text-[#A1A1AA] hover:text-[#F4F4F5]"
                      }`}
                    >
                      {mode}
                    </button>
                  ))}
                </div>
              </div>

              {/* Themes Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                {filteredThemes.map((t) => {
                  const isSelected = preferences.theme === t.id;
                  return (
                    <div
                      key={t.id}
                      onClick={() => handleUpdate({ theme: t.id })}
                      className={`p-2.5 rounded-lg border transition cursor-pointer flex items-center justify-between group ${
                        isSelected
                          ? "bg-[#242B50] border-[#4776F5] shadow-sm"
                          : "bg-[#101116] border-[#2C303A] hover:border-[#4776F5]/50"
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        {/* Color swatch */}
                        <div
                          className="h-7 w-7 rounded-md border border-[#2C303A] flex items-center justify-center font-mono text-[9px] font-bold shrink-0"
                          style={{
                            backgroundColor: t.background,
                            color: t.textColor,
                          }}
                        >
                          {"</>"}
                        </div>

                        <div>
                          <div className="font-medium text-xs text-[#F4F4F5] group-hover:text-[#4776F5] transition flex items-center gap-1.5">
                            <span>{t.name}</span>
                            {t.id === "evermore-black" && (
                              <span className="text-[9px] px-1.5 py-0.2 bg-[#4776F5]/15 text-[#4776F5] rounded font-mono">
                                DEFAULT
                              </span>
                            )}
                          </div>
                          <span className="text-[10px] text-[#71717A] capitalize">
                            {t.type} Palette
                          </span>
                        </div>
                      </div>

                      {isSelected && (
                        <div className="h-4 w-4 rounded-full bg-[#4776F5] flex items-center justify-center text-[#F4F4F5]">
                          <Check className="w-2.5 h-2.5 stroke-[3]" />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            /* Settings Tab */
            <div className="space-y-4 text-xs text-[#A1A1AA]">
              {/* Font Size & Line Height */}
              <div className="grid grid-cols-2 gap-3">
                <div className="bg-[#101116] p-3 rounded-lg border border-[#2C303A] space-y-2">
                  <div className="flex justify-between items-center">
                    <label className="font-medium text-[#F4F4F5] flex items-center gap-1.5">
                      <Type className="w-3.5 h-3.5 text-[#4776F5]" />
                      <span>Font Size</span>
                    </label>
                    <span className="font-mono text-[#4776F5] font-bold">
                      {preferences.fontSize}px
                    </span>
                  </div>
                  <input
                    type="range"
                    min={12}
                    max={20}
                    step={1}
                    value={preferences.fontSize}
                    onChange={(e) =>
                      handleUpdate({ fontSize: parseInt(e.target.value, 10) })
                    }
                    className="w-full accent-[#4776F5] cursor-pointer"
                  />
                </div>

                <div className="bg-[#101116] p-3 rounded-lg border border-[#2C303A] space-y-2">
                  <div className="flex justify-between items-center">
                    <label className="font-medium text-[#F4F4F5]">Tab Indentation</label>
                    <span className="font-mono text-[#4776F5] font-bold">
                      {preferences.tabSize} spaces
                    </span>
                  </div>
                  <div className="flex gap-2">
                    {[2, 4].map((size) => (
                      <button
                        key={size}
                        onClick={() => handleUpdate({ tabSize: size })}
                        className={`flex-1 py-1 rounded-md border font-mono text-xs font-medium transition ${
                          preferences.tabSize === size
                            ? "bg-[#242B50] border-[#4776F5] text-[#F4F4F5]"
                            : "bg-[#0D0E12] border-[#2C303A] text-[#A1A1AA] hover:text-[#F4F4F5]"
                        }`}
                      >
                        {size} spaces
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Toggles Grid */}
              <div className="bg-[#101116] p-3 rounded-lg border border-[#2C303A] space-y-2.5">
                <div className="flex items-center justify-between py-1 border-b border-[#2C303A]/60">
                  <div>
                    <div className="font-medium text-[#F4F4F5]">Code Minimap</div>
                    <div className="text-[11px] text-[#71717A]">
                      Display a compact code overview alongside the editor
                    </div>
                  </div>
                  <button
                    onClick={() => handleUpdate({ minimap: !preferences.minimap })}
                    className={`w-9 h-5 rounded-full transition p-0.5 flex items-center ${
                      preferences.minimap ? "bg-[#4776F5]" : "bg-[#2C303A]"
                    }`}
                  >
                    <div
                      className={`w-4 h-4 rounded-full bg-[#F4F4F5] transition-transform ${
                        preferences.minimap ? "translate-x-4" : "translate-x-0"
                      }`}
                    />
                  </button>
                </div>

                <div className="flex items-center justify-between py-1 border-b border-[#2C303A]/60">
                  <div>
                    <div className="font-medium text-[#F4F4F5]">Word Wrap</div>
                    <div className="text-[11px] text-[#71717A]">
                      Wrap long lines to fit within editor boundaries
                    </div>
                  </div>
                  <button
                    onClick={() =>
                      handleUpdate({
                        wordWrap: preferences.wordWrap === "on" ? "off" : "on",
                      })
                    }
                    className={`w-9 h-5 rounded-full transition p-0.5 flex items-center ${
                      preferences.wordWrap === "on" ? "bg-[#4776F5]" : "bg-[#2C303A]"
                    }`}
                  >
                    <div
                      className={`w-4 h-4 rounded-full bg-[#F4F4F5] transition-transform ${
                        preferences.wordWrap === "on"
                          ? "translate-x-4"
                          : "translate-x-0"
                      }`}
                    />
                  </button>
                </div>

                <div className="flex items-center justify-between py-1 border-b border-[#2C303A]/60">
                  <div>
                    <div className="font-medium text-[#F4F4F5]">Line Numbers</div>
                    <div className="text-[11px] text-[#71717A]">
                      Display line counters in the editor gutter
                    </div>
                  </div>
                  <button
                    onClick={() =>
                      handleUpdate({
                        lineNumbers:
                          preferences.lineNumbers === "on" ? "off" : "on",
                      })
                    }
                    className={`w-9 h-5 rounded-full transition p-0.5 flex items-center ${
                      preferences.lineNumbers === "on"
                        ? "bg-[#4776F5]"
                        : "bg-[#2C303A]"
                    }`}
                  >
                    <div
                      className={`w-4 h-4 rounded-full bg-[#F4F4F5] transition-transform ${
                        preferences.lineNumbers === "on"
                          ? "translate-x-4"
                          : "translate-x-0"
                      }`}
                    />
                  </button>
                </div>

                <div className="flex items-center justify-between py-1">
                  <div>
                    <div className="font-medium text-[#F4F4F5]">Bracket Pair Colorization</div>
                    <div className="text-[11px] text-[#71717A]">
                      Highlight matching brackets and braces in distinct colors
                    </div>
                  </div>
                  <button
                    onClick={() =>
                      handleUpdate({
                        bracketPairColorization:
                          !preferences.bracketPairColorization,
                      })
                    }
                    className={`w-9 h-5 rounded-full transition p-0.5 flex items-center ${
                      preferences.bracketPairColorization
                        ? "bg-[#4776F5]"
                        : "bg-[#2C303A]"
                    }`}
                  >
                    <div
                      className={`w-4 h-4 rounded-full bg-[#F4F4F5] transition-transform ${
                        preferences.bracketPairColorization
                          ? "translate-x-4"
                          : "translate-x-0"
                      }`}
                    />
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
};
