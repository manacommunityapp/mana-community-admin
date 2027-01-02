import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);

async function loadWorkspaceTsModule<T>(specifier: string): Promise<T> {
  const filePath = require.resolve(specifier);
  const source = fs.readFileSync(filePath, "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  });
  return (await import(`data:text/javascript;base64,${Buffer.from(outputText).toString("base64")}`)) as T;
}

const { NOD_PORTAL_PROFILES } = await loadWorkspaceTsModule<{
  NOD_PORTAL_PROFILES: Record<string, { id: string; surface: string; skill: string; guardrails: readonly string[] }>;
}>("@manacommunityapp/api-sdk/nod");
const { listPortalNodModules, resolveNodModuleContext } = await loadWorkspaceTsModule<{
  listPortalNodModules: (portal: string) => Array<{ moduleKey: string; workflowSlug: string }>;
  resolveNodModuleContext: (portal: string, pathname: string) => { moduleKey: string; workflowSlug: string };
}>("@manacommunityapp/api-sdk/nod-modules");

const PORTAL_ID = "community-admin" as const;
const PORTAL_ROUTES = [
  "/",
  "/academy",
  "/access-control",
  "/access-moderation",
  "/analytics",
  "/brs",
  "/complaints",
  "/cpos/crm",
  "/cpos/properties",
  "/email-gallery",
  "/enterprise-ops",
  "/event-admin",
  "/event-budgets",
  "/events",
  "/expense-approvals",
  "/facilities",
  "/facility-bookings",
  "/finance",
  "/finance-erp",
  "/governance",
  "/governance-ext",
  "/inventory",
  "/kyc",
  "/maintenance",
  "/members",
  "/notices",
  "/parking-slots",
  "/procurement",
  "/reports",
  "/restaurant-ops",
  "/retail-pos",
  "/society-dues",
  "/tournament-budgets",
  "/wellness-basket",
  "/workforce",
] as const;

describe("Mana Community Admin Nod module coverage", () => {
  it("exposes valid Nod portal profile and deduplicated module catalog", () => {
    const profile = NOD_PORTAL_PROFILES[PORTAL_ID];
    assert.equal(profile.id, PORTAL_ID);
    assert.equal(profile.surface, "web");
    assert.ok(profile.skill.length > 0);
    assert.ok(profile.guardrails.length > 0);

    const modules = listPortalNodModules(PORTAL_ID);
    assert.ok(modules.length > 0);
    const keys = new Set(modules.map((m) => m.moduleKey));
    assert.equal(keys.size, modules.length, "Duplicate moduleKey entries in community-admin");
  });

  it("resolves every Community Admin route to a contextual Nod module", () => {
    const modules = listPortalNodModules(PORTAL_ID);
    const rootCtx = resolveNodModuleContext(PORTAL_ID, "/");
    assert.equal(rootCtx.moduleKey, modules[0].moduleKey);

    for (const route of PORTAL_ROUTES) {
      const resolved = resolveNodModuleContext(PORTAL_ID, route);
      assert.ok(resolved.moduleKey.length > 0, `Missing moduleKey for ${route}`);
      assert.ok(resolved.workflowSlug.length > 0, `Missing workflowSlug for ${route}`);
      if (route !== "/") {
        assert.notEqual(resolved.moduleKey, modules[0].moduleKey, `Route ${route} should match a domain module, not overview`);
      }
    }

    assert.equal(resolveNodModuleContext(PORTAL_ID, "/unknown-fallback-path").moduleKey, modules[0].moduleKey);
  });

  it("mounts NodModuleDrawerButton and resolveNodModuleContext in App.tsx", () => {
    const appSrc = fs.readFileSync(path.resolve(__dirname, "../src/App.tsx"), "utf8");
    assert.match(appSrc, /NodModuleDrawerButton/);
    assert.match(appSrc, /resolveNodModuleContext/);
    assert.match(appSrc, /NOD_PORTAL_PROFILES/);
  });
});
