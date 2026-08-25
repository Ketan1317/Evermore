// run-java.js
const PISTON_URL = "http://localhost:2000/api/v2/execute";

async function runJava(code, stdin = "") {
  const response = await fetch(PISTON_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      language: "java",
      version: "*",
      files: [
        {
          name: "Main.java",
          content: code,
        },
      ],
      stdin,
    }),
  });

  if (!response.ok) {
    throw new Error(`Piston error: ${response.status} ${await response.text()}`);
  }

  const result = await response.json();

  return {
    stdout: result.run?.stdout ?? "",
    stderr: result.run?.stderr ?? "",
    output: result.run?.output ?? "",
    code: result.run?.code,
    compileError: result.compile?.stderr ?? "",
  };
}

(async () => {
  const javaCode = `
public class Main {
  public static void main(String[] args) {
    System.out.println("Hello from Java!");
  }
}
`;

  try {
    const result = await runJava(javaCode);

    console.log("Exit code:", result.code);
    console.log("Output:", result.output);

    if (result.compileError) {
      console.error("Compile error:", result.compileError);
    }
  } catch (error) {
    console.error(error.message);
  }
})();