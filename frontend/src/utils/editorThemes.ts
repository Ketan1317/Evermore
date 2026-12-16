import type { Monaco } from "@monaco-editor/react";

export interface EditorThemeDefinition {
  id: string;
  name: string;
  type: "dark" | "light";
  background: string;
  panelBg: string;
  accent: string;
  textColor: string;
  define?: (monaco: Monaco) => void;
}

export interface EditorPreferences {
  theme: string;
  fontSize: number;
  lineHeight: number;
  tabSize: number;
  wordWrap: "on" | "off";
  minimap: boolean;
  lineNumbers: "on" | "off";
  bracketPairColorization: boolean;
  cursorStyle: "line" | "block" | "underline";
  smoothScrolling: boolean;
  fontFamily: string;
}

export const DEFAULT_PREFERENCES: EditorPreferences = {
  theme: "evermore-black",
  fontSize: 14,
  lineHeight: 1.6,
  tabSize: 4,
  wordWrap: "on",
  minimap: false,
  lineNumbers: "on",
  bracketPairColorization: true,
  cursorStyle: "line",
  smoothScrolling: true,
  fontFamily: "'JetBrains Mono', 'Fira Code', Menlo, Consolas, monospace",
};

export const EDITOR_THEMES: EditorThemeDefinition[] = [
  // --- Dark Themes ---
  {
    id: "evermore-black",
    name: "Evermore Obsidian",
    type: "dark",
    background: "#111318",
    panelBg: "#181A20",
    accent: "#4776F5",
    textColor: "#F4F4F5",
    define: (monaco) => {
      monaco.editor.defineTheme("evermore-black", {
        base: "vs-dark",
        inherit: true,
        rules: [
          { token: "", foreground: "F4F4F5", background: "111318" },
          { token: "comment", foreground: "71717A", fontStyle: "italic" },
          { token: "keyword", foreground: "4776F5", fontStyle: "bold" },
          { token: "identifier", foreground: "F4F4F5" },
          { token: "string", foreground: "34D399" },
          { token: "number", foreground: "FBBF24" },
          { token: "delimiter", foreground: "A1A1AA" },
          { token: "type", foreground: "818CF8" },
          { token: "function", foreground: "34D399" },
        ],
        colors: {
          "editor.background": "#111318",
          "editor.foreground": "#F4F4F5",
          "editorCursor.foreground": "#4776F5",
          "editor.lineHighlightBackground": "#181A20",
          "editorLineNumber.foreground": "#71717A",
          "editorLineNumber.activeForeground": "#4776F5",
          "editor.selectionBackground": "#242B50",
          "editor.inactiveSelectionBackground": "#1F222B",
          "editorIndentGuide.background": "#1F222B",
          "editorIndentGuide.activeBackground": "#2C303A",
          "editorBracketMatch.background": "#242B50",
          "editorBracketMatch.border": "#4776F5",
        },
      });
    },
  },
  {
    id: "dracula",
    name: "Dracula",
    type: "dark",
    background: "#282A36",
    panelBg: "#21222C",
    accent: "#BD93F9",
    textColor: "#F8F8F2",
    define: (monaco) => {
      monaco.editor.defineTheme("dracula", {
        base: "vs-dark",
        inherit: true,
        rules: [
          { token: "", foreground: "F8F8F2", background: "282A36" },
          { token: "comment", foreground: "6272A4", fontStyle: "italic" },
          { token: "keyword", foreground: "FF79C6" },
          { token: "string", foreground: "F1FA8C" },
          { token: "number", foreground: "BD93F9" },
          { token: "type", foreground: "8BE9FD" },
          { token: "function", foreground: "50FA7B" },
        ],
        colors: {
          "editor.background": "#282A36",
          "editor.foreground": "#F8F8F2",
          "editorCursor.foreground": "#FF79C6",
          "editor.lineHighlightBackground": "#343746",
          "editorLineNumber.foreground": "#6272A4",
          "editor.selectionBackground": "#44475A",
        },
      });
    },
  },
  {
    id: "tokyo-night",
    name: "Tokyo Night",
    type: "dark",
    background: "#1A1B26",
    panelBg: "#16161E",
    accent: "#7AA2F7",
    textColor: "#A9B1D6",
    define: (monaco) => {
      monaco.editor.defineTheme("tokyo-night", {
        base: "vs-dark",
        inherit: true,
        rules: [
          { token: "", foreground: "A9B1D6", background: "1A1B26" },
          { token: "comment", foreground: "565F89", fontStyle: "italic" },
          { token: "keyword", foreground: "BB9AF7" },
          { token: "string", foreground: "9ECE6A" },
          { token: "number", foreground: "FF9E64" },
          { token: "type", foreground: "7AA2F7" },
          { token: "function", foreground: "7DCFFF" },
        ],
        colors: {
          "editor.background": "#1A1B26",
          "editor.foreground": "#A9B1D6",
          "editorCursor.foreground": "#C0CAF5",
          "editor.lineHighlightBackground": "#292E42",
          "editorLineNumber.foreground": "#3B4261",
          "editor.selectionBackground": "#33467C",
        },
      });
    },
  },
  {
    id: "nord",
    name: "Nord",
    type: "dark",
    background: "#2E3440",
    panelBg: "#242933",
    accent: "#88C0D0",
    textColor: "#D8DEE9",
    define: (monaco) => {
      monaco.editor.defineTheme("nord", {
        base: "vs-dark",
        inherit: true,
        rules: [
          { token: "", foreground: "D8DEE9", background: "2E3440" },
          { token: "comment", foreground: "4C566A", fontStyle: "italic" },
          { token: "keyword", foreground: "81A1C1" },
          { token: "string", foreground: "A3BE8C" },
          { token: "number", foreground: "B48EAD" },
          { token: "type", foreground: "8FBCBB" },
          { token: "function", foreground: "88C0D0" },
        ],
        colors: {
          "editor.background": "#2E3440",
          "editor.foreground": "#D8DEE9",
          "editorCursor.foreground": "#D8DEE9",
          "editor.lineHighlightBackground": "#3B4252",
          "editorLineNumber.foreground": "#4C566A",
          "editor.selectionBackground": "#434C5E",
        },
      });
    },
  },
  {
    id: "one-dark-pro",
    name: "One Dark Pro",
    type: "dark",
    background: "#282C34",
    panelBg: "#21252B",
    accent: "#61AFEF",
    textColor: "#ABB2BF",
    define: (monaco) => {
      monaco.editor.defineTheme("one-dark-pro", {
        base: "vs-dark",
        inherit: true,
        rules: [
          { token: "", foreground: "ABB2BF", background: "282C34" },
          { token: "comment", foreground: "5C6370", fontStyle: "italic" },
          { token: "keyword", foreground: "C678DD" },
          { token: "string", foreground: "98C379" },
          { token: "number", foreground: "D19A66" },
          { token: "type", foreground: "E5C07B" },
          { token: "function", foreground: "61AFEF" },
        ],
        colors: {
          "editor.background": "#282C34",
          "editor.foreground": "#ABB2BF",
          "editorCursor.foreground": "#528BFF",
          "editor.lineHighlightBackground": "#2C313C",
          "editorLineNumber.foreground": "#4B5263",
          "editor.selectionBackground": "#3E4451",
        },
      });
    },
  },
  {
    id: "github-dark",
    name: "GitHub Dark",
    type: "dark",
    background: "#0D1117",
    panelBg: "#010409",
    accent: "#58A6FF",
    textColor: "#C9D1D9",
    define: (monaco) => {
      monaco.editor.defineTheme("github-dark", {
        base: "vs-dark",
        inherit: true,
        rules: [
          { token: "", foreground: "C9D1D9", background: "0D1117" },
          { token: "comment", foreground: "8B949E", fontStyle: "italic" },
          { token: "keyword", foreground: "FF7B72" },
          { token: "string", foreground: "A5D6FF" },
          { token: "number", foreground: "79C0FF" },
          { token: "type", foreground: "FFA657" },
          { token: "function", foreground: "D2A8FF" },
        ],
        colors: {
          "editor.background": "#0D1117",
          "editor.foreground": "#C9D1D9",
          "editorCursor.foreground": "#58A6FF",
          "editor.lineHighlightBackground": "#161B22",
          "editorLineNumber.foreground": "#484F58",
          "editor.selectionBackground": "#1F6FEB40",
        },
      });
    },
  },
  {
    id: "catppuccin-mocha",
    name: "Catppuccin Mocha",
    type: "dark",
    background: "#1E1E2E",
    panelBg: "#181825",
    accent: "#CBA6F7",
    textColor: "#CDD6F4",
    define: (monaco) => {
      monaco.editor.defineTheme("catppuccin-mocha", {
        base: "vs-dark",
        inherit: true,
        rules: [
          { token: "", foreground: "CDD6F4", background: "1E1E2E" },
          { token: "comment", foreground: "6C7086", fontStyle: "italic" },
          { token: "keyword", foreground: "CBA6F7" },
          { token: "string", foreground: "A6E3A1" },
          { token: "number", foreground: "FAB387" },
          { token: "type", foreground: "F9E2AF" },
          { token: "function", foreground: "89B4FA" },
        ],
        colors: {
          "editor.background": "#1E1E2E",
          "editor.foreground": "#CDD6F4",
          "editorCursor.foreground": "#F5E0DC",
          "editor.lineHighlightBackground": "#313244",
          "editorLineNumber.foreground": "#585B70",
          "editor.selectionBackground": "#45475A",
        },
      });
    },
  },

  // --- Light Themes ---
  {
    id: "evermore-light",
    name: "Evermore Daylight",
    type: "light",
    background: "#FFFFFF",
    panelBg: "#F8FAFC",
    accent: "#2563EB",
    textColor: "#0F172A",
    define: (monaco) => {
      monaco.editor.defineTheme("evermore-light", {
        base: "vs",
        inherit: true,
        rules: [
          { token: "", foreground: "0F172A", background: "FFFFFF" },
          { token: "comment", foreground: "64748B", fontStyle: "italic" },
          { token: "keyword", foreground: "2563EB", fontStyle: "bold" },
          { token: "identifier", foreground: "0F172A" },
          { token: "string", foreground: "059669" },
          { token: "number", foreground: "D97706" },
          { token: "delimiter", foreground: "475569" },
          { token: "type", foreground: "4F46E5" },
          { token: "function", foreground: "1D4ED8" },
        ],
        colors: {
          "editor.background": "#FFFFFF",
          "editor.foreground": "#0F172A",
          "editorCursor.foreground": "#2563EB",
          "editor.lineHighlightBackground": "#F8FAFC",
          "editorLineNumber.foreground": "#94A3B8",
          "editorLineNumber.activeForeground": "#2563EB",
          "editor.selectionBackground": "#DBEAFE",
          "editor.inactiveSelectionBackground": "#F1F5F9",
          "editorIndentGuide.background": "#E2E8F0",
          "editorIndentGuide.activeBackground": "#CBD5E1",
          "editorBracketMatch.background": "#DBEAFE",
          "editorBracketMatch.border": "#2563EB",
        },
      });
    },
  },
  {
    id: "github-light",
    name: "GitHub Light",
    type: "light",
    background: "#FFFFFF",
    panelBg: "#F6F8FA",
    accent: "#0969DA",
    textColor: "#24292F",
    define: (monaco) => {
      monaco.editor.defineTheme("github-light", {
        base: "vs",
        inherit: true,
        rules: [
          { token: "", foreground: "24292F", background: "FFFFFF" },
          { token: "comment", foreground: "6E7781", fontStyle: "italic" },
          { token: "keyword", foreground: "CF222E" },
          { token: "string", foreground: "0A3069" },
          { token: "number", foreground: "0550AE" },
          { token: "type", foreground: "953800" },
          { token: "function", foreground: "8250DF" },
        ],
        colors: {
          "editor.background": "#FFFFFF",
          "editor.foreground": "#24292F",
          "editorCursor.foreground": "#0969DA",
          "editor.lineHighlightBackground": "#F6F8FA",
          "editorLineNumber.foreground": "#8C959F",
          "editor.selectionBackground": "#B6D7A880",
        },
      });
    },
  },
  {
    id: "catppuccin-latte",
    name: "Catppuccin Latte",
    type: "light",
    background: "#EFF1F5",
    panelBg: "#E6E9EF",
    accent: "#8839EF",
    textColor: "#4C4F69",
    define: (monaco) => {
      monaco.editor.defineTheme("catppuccin-latte", {
        base: "vs",
        inherit: true,
        rules: [
          { token: "", foreground: "4C4F69", background: "EFF1F5" },
          { token: "comment", foreground: "9CA0B0", fontStyle: "italic" },
          { token: "keyword", foreground: "8839EF" },
          { token: "string", foreground: "40A02B" },
          { token: "number", foreground: "FE640B" },
          { token: "type", foreground: "DF8E1D" },
          { token: "function", foreground: "1E66F5" },
        ],
        colors: {
          "editor.background": "#EFF1F5",
          "editor.foreground": "#4C4F69",
          "editorCursor.foreground": "#DC8A78",
          "editor.lineHighlightBackground": "#CCD0DA",
          "editorLineNumber.foreground": "#8C8FA1",
          "editor.selectionBackground": "#ACB0BE",
        },
      });
    },
  },
];

// Helper to register all custom themes with Monaco instance
export const registerAllEditorThemes = (monaco: Monaco) => {
  EDITOR_THEMES.forEach((theme) => {
    if (theme.define) {
      theme.define(monaco);
    }
  });
};

// LocalStorage helpers for Editor preferences
const PREFERENCES_KEY = "evermore_editor_prefs";

export const getStoredPreferences = (): EditorPreferences => {
  try {
    const raw = localStorage.getItem(PREFERENCES_KEY);
    if (!raw) return DEFAULT_PREFERENCES;
    return { ...DEFAULT_PREFERENCES, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_PREFERENCES;
  }
};

export const savePreferences = (prefs: Partial<EditorPreferences>): EditorPreferences => {
  const current = getStoredPreferences();
  const updated = { ...current, ...prefs };
  try {
    localStorage.setItem(PREFERENCES_KEY, JSON.stringify(updated));
  } catch (e) {
    console.error("Failed to save editor preferences:", e);
  }
  return updated;
};

/** Resolve active Monaco theme so default dark/light follows the app UI theme smoothly */
export const resolveEditorTheme = (selectedTheme: string, uiTheme: "dark" | "light"): string => {
  if (uiTheme === "light" && selectedTheme === "evermore-black") {
    return "evermore-light";
  }
  if (uiTheme === "dark" && selectedTheme === "evermore-light") {
    return "evermore-black";
  }
  return selectedTheme;
};
