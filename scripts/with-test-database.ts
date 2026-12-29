type TestDatabaseCommand = "integration" | "push" | "seed" | "e2e";

export function requireTestDatabaseUrl(value: string | undefined): string {
  const databaseUrl = value?.trim();
  if (!databaseUrl) {
    throw new Error("TEST_DATABASE_URL chưa được cấu hình.");
  }

  let url: URL;
  try {
    url = new URL(databaseUrl);
  } catch {
    throw new Error("TEST_DATABASE_URL không phải URL PostgreSQL hợp lệ.");
  }

  if (url.protocol !== "postgres:" && url.protocol !== "postgresql:") {
    throw new Error("TEST_DATABASE_URL phải dùng giao thức PostgreSQL.");
  }

  let databaseName: string;
  try {
    databaseName = decodeURIComponent(url.pathname.replace(/^\/+/, ""));
  } catch {
    throw new Error("Tên database trong TEST_DATABASE_URL không hợp lệ.");
  }

  if (!/(?:^|[_-])test(?:$|[_-])/i.test(databaseName)) {
    throw new Error("Tên database trong TEST_DATABASE_URL phải có thành phần 'test'.");
  }

  return databaseUrl;
}

function commandFor(mode: TestDatabaseCommand, extraArgs: string[]): string[] {
  switch (mode) {
    case "integration":
      return [
        process.execPath,
        "test",
        "tests/integration.test.ts",
        "tests/integration-fridge.test.ts",
        ...extraArgs,
      ];
    case "push":
      if (extraArgs.length > 0) throw new Error("Lệnh push không nhận tham số bổ sung.");
      if (process.env.TEST_DATABASE_AUTO_APPROVE_SCHEMA === "true") {
        return [process.execPath, "x", "drizzle-kit", "push", "--force"];
      }
      return [process.execPath, "run", "db:push"];
    case "seed":
      if (extraArgs.length > 0) throw new Error("Lệnh seed không nhận tham số bổ sung.");
      return [process.execPath, "run", "db:seed"];
    case "e2e":
      return [process.execPath, "x", "--bun", "playwright", "test", ...extraArgs];
  }
}

function run(): void {
  const mode = process.argv[2] as TestDatabaseCommand | undefined;
  if (mode !== "integration" && mode !== "push" && mode !== "seed" && mode !== "e2e") {
    console.error("Cách dùng: bun scripts/with-test-database.ts <integration|push|seed|e2e>");
    process.exitCode = 1;
    return;
  }

  let testDatabaseUrl: string;
  try {
    testDatabaseUrl = requireTestDatabaseUrl(process.env.TEST_DATABASE_URL);
  } catch (error) {
    console.error(error instanceof Error ? error.message : "TEST_DATABASE_URL không hợp lệ.");
    process.exitCode = 1;
    return;
  }

  const result = Bun.spawnSync({
    cmd: commandFor(mode, process.argv.slice(3)),
    env: { ...process.env, DATABASE_URL: testDatabaseUrl },
    stdin: "inherit",
    stdout: "inherit",
    stderr: "inherit",
  });
  process.exitCode = result.exitCode ?? 1;
}

if (import.meta.main) {
  run();
}
