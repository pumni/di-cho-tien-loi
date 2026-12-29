import { describe, expect, test } from "bun:test";
import { requireTestDatabaseUrl } from "../scripts/with-test-database";

describe("Integration test database guard", () => {
  test("requires an explicit test database URL", () => {
    expect(() => requireTestDatabaseUrl(undefined)).toThrow("TEST_DATABASE_URL");
  });

  test("rejects malformed or non-PostgreSQL URLs", () => {
    expect(() => requireTestDatabaseUrl("not-a-url")).toThrow("URL PostgreSQL");
    expect(() => requireTestDatabaseUrl("https://example.com/my_test_db")).toThrow(
      "giao thức PostgreSQL"
    );
  });

  test("rejects database names that do not identify a test database", () => {
    expect(() =>
      requireTestDatabaseUrl("postgresql://postgres:postgres@localhost:5432/di_cho_tien_loi")
    ).toThrow("phải có thành phần 'test'");
  });

  test("accepts a PostgreSQL database with a test name", () => {
    const url = "postgresql://postgres:postgres@localhost:5432/di_cho_tien_loi_test";
    expect(requireTestDatabaseUrl(` ${url} `)).toBe(url);
  });
});
