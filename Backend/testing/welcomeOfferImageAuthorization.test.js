import assert from "node:assert/strict";
import test from "node:test";
import AdminUser from "../models/AdminUser.js";
import requirePermission from "../middlewares/requirePermission.js";

const runPermissionCheck = async (permissions, admin = { status: "active", role: { isActive: true } }) => {
  const req = { admin: { adminId: "507f1f77bcf86cd799439011" } };
  const result = { statusCode: null, body: null, nextCalled: false };
  const res = {
    status(statusCode) {
      result.statusCode = statusCode;
      return this;
    },
    json(body) {
      result.body = body;
      return this;
    },
  };
  const query = {
    select() {
      return this;
    },
    populate() {
      return this;
    },
    then(resolve, reject) {
      return Promise.resolve({
        ...admin,
        role: admin.role ? { ...admin.role, permissions } : null,
      }).then(resolve, reject);
    },
  };
  const next = () => {
    result.nextCalled = true;
  };
  return { req, res, result, query, next };
};

test("welcome image update permission denies admins without settings:update", async (t) => {
  const check = await runPermissionCheck([{ resource: "settings", action: "read" }]);
  t.mock.method(AdminUser, "findById", () => check.query);
  await requirePermission("settings", "update")(check.req, check.res, check.next);

  assert.equal(check.result.statusCode, 403);
  assert.equal(check.result.nextCalled, false);
});

test("welcome image update permission allows active admins with settings:update", async (t) => {
  const check = await runPermissionCheck([{ resource: "settings", action: "update" }]);
  t.mock.method(AdminUser, "findById", () => check.query);
  await requirePermission("settings", "update")(check.req, check.res, check.next);

  assert.equal(check.result.nextCalled, true);
});
