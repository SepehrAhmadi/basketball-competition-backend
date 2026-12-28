import test from "node:test";
import assert from "node:assert/strict";
import {
  getOrganizerRoomsForSession,
  getPlatformRoomsForSession,
  isOrganizerRoom,
  isPlatformRoom,
  organizerOwnerRoom,
  organizerPermRoom,
  PLATFORM_ALL_ROOM,
  platformPermRoom,
} from "./realtime.rooms.ts";

test("getOrganizerRoomsForSession returns only owner room for OWNER", () => {
  const rooms = getOrganizerRoomsForSession(42, true, []);
  assert.deepEqual(rooms, [organizerOwnerRoom(42)]);
  assert.equal(rooms[0], "organizer:42:owner");
});

test("getOrganizerRoomsForSession expands ALL permissions including non-.view codes", () => {
  const rooms = getOrganizerRoomsForSession(7, false, ["leagues.update"]);
  assert.ok(rooms.includes(organizerPermRoom(7, "leagues.update")));
  assert.ok(rooms.includes(organizerPermRoom(7, "leagues.view")));
  assert.ok(rooms.includes(organizerPermRoom(7, "seasons.view")));
  assert.equal(rooms.includes(organizerOwnerRoom(7)), false);
  assert.equal(rooms.includes(organizerPermRoom(8, "leagues.view")), false);
});

test("isOrganizerRoom distinguishes global and tenant-specific rooms", () => {
  assert.equal(isOrganizerRoom("organizer:7:owner"), true);
  assert.equal(isOrganizerRoom("organizer:7:perm:games.view", 7), true);
  assert.equal(isOrganizerRoom("organizer:8:perm:games.view", 7), false);
  assert.equal(isOrganizerRoom("admin:all"), false);
  assert.equal(isOrganizerRoom("ops:all"), false);
});

test("getPlatformRoomsForSession separates super admin and role permissions", () => {
  assert.deepEqual(getPlatformRoomsForSession(true, []), [PLATFORM_ALL_ROOM]);
  const staffRooms = getPlatformRoomsForSession(false, ["ops.leagues.review"]);
  assert.ok(staffRooms.includes(platformPermRoom("ops.leagues.review")));
  assert.ok(staffRooms.includes(platformPermRoom("ops.organizers.view")));
  assert.equal(staffRooms.includes(PLATFORM_ALL_ROOM), false);
});

test("isPlatformRoom matches only ops rooms", () => {
  assert.equal(isPlatformRoom(PLATFORM_ALL_ROOM), true);
  assert.equal(isPlatformRoom("ops:perm:ops.leagues.review"), true);
  assert.equal(isPlatformRoom("admin:all"), false);
  assert.equal(isPlatformRoom("organizer:1:owner"), false);
});
