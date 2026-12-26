import { expect, it } from "vitest";
import { changeCode, createVault, openVault, seal, unseal } from "@/data/vault";

it("only opens with the right code, before and after changing it", async () => {
  const { vault, key } = await createVault("quiet-river");
  const sealed = await seal(key, { note: "private" });
  expect(new TextDecoder().decode(sealed.data)).not.toContain("private");
  expect(await openVault(vault, "wrong-code")).toBeNull();
  expect(await unseal((await openVault(vault, "quiet-river"))!, sealed)).toEqual({ note: "private" });

  expect(await changeCode(vault, "wrong-code", "new-code")).toBeNull();
  const changed = (await changeCode(vault, "quiet-river", "new-code"))!;
  expect(await openVault(changed, "quiet-river")).toBeNull();
  expect(await unseal((await openVault(changed, "new-code"))!, sealed)).toEqual({ note: "private" });
});
