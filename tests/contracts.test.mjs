import test from "node:test";
import assert from "node:assert/strict";
import {
  isId,
  isHistory,
  isMessageEvent,
  isLogin,
  pageOf,
  isUser,
} from "../src/api/schema.ts";
import { compareIds, mergeMessages } from "../src/utils/messages.ts";

const message = (id, content = "你好") => ({
  id,
  conversationId: "1",
  senderId: "2",
  clientId: `message-${id}`,
  content,
  createTime: "2026-12-01T08:00:00Z",
});
test("IDs retain int64 precision and reject unsafe numeric or malformed values", () => {
  assert.equal(isId("9007199254740993"), true);
  assert.equal(isId("9223372036854775807"), true);
  for (const invalid of [
    9007199254740993,
    "0",
    "-1",
    "01",
    "9223372036854775808",
    "",
    "bad",
  ])
    assert.equal(isId(invalid), false);
  assert.equal(compareIds("9007199254740993", "9007199254740992"), 1);
});
test("contract guards reject guessed or malformed payloads", () => {
  assert.equal(
    isLogin({
      accessToken: "test",
      tokenType: "Bearer",
      user: { id: "1", username: "alice", nickname: "Alice" },
    }),
    true,
  );
  assert.equal(isLogin({ token: "test", user: {} }), false);
  assert.equal(
    pageOf(isUser)({ list: {}, total: 0, pageNum: 1, pageSize: 20 }),
    false,
  );
  assert.equal(isHistory({ list: [], hasMore: false, nextCursor: "0" }), true);
  assert.equal(
    isHistory({ list: [message("1")], hasMore: false, nextCursor: "1" }),
    true,
  );
  assert.equal(isHistory({ list: [], hasMore: false, nextCursor: 0 }), false);
  assert.equal(isMessageEvent({ type: "message", data: message("1") }), true);
  assert.equal(
    isMessageEvent({ type: "message", data: { ...message("1"), senderId: 2 } }),
    false,
  );
});
test("overlapping history, realtime events and HTTP acknowledgements deduplicate and sort", () => {
  const current = [message("9007199254740993"), message("9007199254740991")];
  const merged = mergeMessages(current, [
    message("9007199254740992"),
    message("9007199254740993"),
  ]);
  assert.deepEqual(
    merged.map((item) => item.id),
    ["9007199254740991", "9007199254740992", "9007199254740993"],
  );
  assert.equal(current.length, 2);
  assert.equal(mergeMessages(merged, [message("9007199254740993")]).length, 3);
});
