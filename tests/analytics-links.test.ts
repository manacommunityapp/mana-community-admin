import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { resolveCommunityAdminLink } from "../src/lib/analyticsLinks.ts";

describe("resolveCommunityAdminLink", () => {
  it("maps extracted monolith links to community-admin routes", () => {
    assert.equal(resolveCommunityAdminLink("/admin"), "/members");
    assert.equal(resolveCommunityAdminLink("/bookings"), "/facility-bookings");
    assert.equal(resolveCommunityAdminLink("/helpdesk"), "/complaints");
    assert.equal(resolveCommunityAdminLink("/events"), "/events");
    assert.equal(resolveCommunityAdminLink("/facilities"), "/facilities");
    assert.equal(resolveCommunityAdminLink("/finance"), "/finance");
    assert.equal(resolveCommunityAdminLink("/cfbos/dashboard"), "/finance");
    assert.equal(resolveCommunityAdminLink("/reports"), "/reports");
  });

  it("drops unextracted module links so users do not hit dead routes", () => {
    assert.equal(resolveCommunityAdminLink("/tenancy/workflows"), null);
    assert.equal(resolveCommunityAdminLink("/governance/meetings"), null);
    assert.equal(resolveCommunityAdminLink("/builder/handover"), null);
    assert.equal(resolveCommunityAdminLink("/feed"), null);
    assert.equal(resolveCommunityAdminLink(null), null);
  });
});
