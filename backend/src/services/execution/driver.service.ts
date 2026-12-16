import { isExecutionLanguage } from "./judge0.service.js";

const starters = {
  python: "import sys\n\n\ndef main():\n    data = sys.stdin.read()\n    # Write your solution here.\n\n\nif __name__ == '__main__':\n    main()\n",
  javascript: "const input = require('node:fs').readFileSync(0, 'utf8');\n\n// Write your solution here.\n",
  typescript: "import * as fs from 'fs';\n\nconst input = fs.readFileSync(0, 'utf8');\n\n// Write your solution here.\n",
  java: "import java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner input = new Scanner(System.in);\n        // Write your solution here.\n    }\n}\n",
  cpp: "#include <iostream>\n\nint main() {\n    // Write your solution here.\n    return 0;\n}\n",
  c: "#include <stdio.h>\n\nint main(void) {\n    // Write your solution here.\n    return 0;\n}\n",
  go: "package main\n\nfunc main() {\n    // Write your solution here.\n}\n",
} as const;

export function starterCode(saved: unknown) {
  const result: Record<string, string> = { ...starters };
  if (!saved || typeof saved !== "object") return result;
  for (const [language, source] of Object.entries(saved)) {
    if (isExecutionLanguage(language) && typeof source === "string" && source.trim()) result[language] = source;
  }
  return result;
}

