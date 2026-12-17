import { describe, expect, it } from "vitest";
import { router } from "@/core/router";

describe("Router operation parsing", () => {
  it("rejects operation identifiers with extra path segments", async () => {
    await expect(router.dispatch("github.repo.extra")).resolves.toMatchObject({
      ok: false,
      stage: "router",
    });
  });

  it("rejects malformed and non-string operation identifiers", async () => {
    await expect(router.dispatch("github")).resolves.toMatchObject({ ok: false });
    await expect(router.dispatch("github..repo")).resolves.toMatchObject({ ok: false });
    await expect(router.dispatch("github.repo/extra")).resolves.toMatchObject({ ok: false });
    await expect(router.dispatch(42 as unknown as string)).resolves.toMatchObject({ ok: false });
  });
});
