import { afterAll, describe, expect, it } from "vitest";
import { newId, saveItems } from "@/lib/items";
import { newFolderId, type CanvasId, type WriterId } from "@/lib/model";
import { FACTORY_PREFERENCES, loadWorld, sendWorldChange, type WorldChange } from "@/lib/world";
import { addMember, becomeAccount, deleteTestUsers, guestUser, newCanvas, signedInUser, userExists, type TestUser } from "./harness";

// ACCT-036: a guest's canvases move into an account that already exists.

const writer = "tab-a" as WriterId;

afterAll(deleteTestUsers);

const send = async (user: TestUser, change: WorldChange) =>
  expect(await sendWorldChange(user.client, writer, change, null)).toEqual({ ok: true, answer: { kind: "accepted" } });

/** A canvas with one question, named so. */
async function canvasOf(owner: TestUser, name: string): Promise<CanvasId> {
  const canvas = (await newCanvas(owner)) as CanvasId;
  await saveItems(owner.client, canvas, writer, [
    { op: "create", id: newId(), kind: "node", createKey: crypto.randomUUID(), groups: { text: { fields: { text: `${name}?` } }, box: { fields: { x: 1, y: 2, w: 210, h: 88 } } } },
  ] as never);
  const { data } = await owner.client.from("canvases").select("name_ver").eq("id", canvas).single();
  await owner.client.rpc("rename_canvas", { p_canvas: canvas, p_writer: writer, p_name: name, p_base: data!.name_ver });
  return canvas;
}
const itemsOf = async (user: TestUser, canvas: string) =>
  (await user.client.from("items").select("id, kind, data, vers, writers, ver, deleted").eq("canvas_id", canvas).order("id")).data;
const names = async (user: TestUser) => (await loadWorld(user.client, user.id)).canvases.map((c) => c.name).sort();
const offer = async (guest: TestUser) => {
  const { data, error } = await guest.client.rpc("offer_guest_canvases");
  if (error) throw error;
  return data as string;
};
const claim = (user: TestUser, secret: string) => user.client.rpc("claim_guest_canvases", { p_secret: secret });

describe("claiming a guest's canvases", () => {
  it("moves canvases, items, folders, placements, preferences and backups, unchanged", async () => {
    const [guest, account] = await Promise.all([guestUser(), signedInUser()]);
    const folder = { id: newFolderId(), name: "Plans", createdAt: 1700000000000, ord: 10 };
    await send(guest, { op: "folder", folder });
    const trip = await canvasOf(guest, "Trip");
    await send(guest, { op: "placement", canvas: trip, patch: { folderId: folder.id, ord: 20 } });
    await send(guest, { op: "preferences", patch: { ...FACTORY_PREFERENCES, homeView: "list", atHome: true } });
    await send(guest, { op: "deleteCanvas", canvas: await canvasOf(guest, "Deleted") }); // leaves a backup
    const items = await itemsOf(guest, trip);
    expect(items).toHaveLength(1);
    const before = await loadWorld(guest.client, guest.id);

    expect(await claim(account, await offer(guest))).toMatchObject({ data: 1, error: null });

    expect(await itemsOf(account, trip)).toEqual(items);
    expect(await loadWorld(account.client, account.id)).toEqual(before);
    expect((await account.client.from("canvas_backups").select("name, owner_id")).data).toEqual([{ name: "Deleted", owner_id: account.id }]);
    // The account owns the canvas: only an owner can delete one.
    await send(account, { op: "deleteCanvas", canvas: trip });
    expect(await names(account)).toEqual([]);
  });

  it("adds to what the account has, and changes none of it", async () => {
    const [guest, account] = await Promise.all([guestUser(), signedInUser()]);
    const mine = { id: newFolderId(), name: "Mine", createdAt: 1700000000000, ord: 10 };
    await send(account, { op: "folder", folder: mine });
    const home = await canvasOf(account, "Home");
    await send(account, { op: "preferences", patch: { ...FACTORY_PREFERENCES, qColor: "#DDEFE7", atHome: false, curCanvasId: home } });
    await send(guest, { op: "folder", folder: { ...mine, name: "The guest's, same id" } });
    await send(guest, { op: "preferences", patch: FACTORY_PREFERENCES });
    await canvasOf(guest, "Trip");

    await claim(account, await offer(guest));

    const world = await loadWorld(account.client, account.id);
    expect(world.canvases.map((c) => c.name).sort()).toEqual(["Home", "Trip"]);
    expect(world.folders).toEqual([mine]);
    // The account's page opens on Canvases once, to show what arrived; nothing else about it changes.
    expect(world.preferences).toEqual({ ...FACTORY_PREFERENCES, qColor: "#DDEFE7", atHome: true, curCanvasId: home });
  });

  it("makes the account the owner of a canvas it was only a member of", async () => {
    const [guest, account] = await Promise.all([guestUser(), signedInUser()]);
    const canvas = await canvasOf(guest, "Shared");
    await addMember(canvas, account, "viewer");
    await claim(account, await offer(guest));
    expect((await loadWorld(account.client, account.id)).canvases).toMatchObject([{ id: canvas, role: "owner" }]);
  });

  it("leaves no guest behind, so a save still on its way is refused and not lost in an account nobody has", async () => {
    const [guest, account] = await Promise.all([guestUser(), signedInUser()]);
    const trip = await canvasOf(guest, "Trip");
    await claim(account, await offer(guest));
    expect(await userExists(guest.id)).toBe(false);
    expect((await guest.client.from("canvases").insert({ id: crypto.randomUUID() })).error).not.toBeNull();
    expect((await guest.client.from("items").select("id").eq("canvas_id", trip)).data).toEqual([]);
  });

  it("works once, with any of the guest's tickets", async () => {
    const [guest, account, other] = await Promise.all([guestUser(), signedInUser(), signedInUser()]);
    await canvasOf(guest, "Trip");
    const [first, second] = [await offer(guest), await offer(guest)];
    expect((await claim(account, first)).data).toBe(1);
    expect((await claim(account, first)).data).toBe(0);
    expect((await claim(other, second)).data).toBe(0);
    expect(await names(account)).toEqual(["Trip"]);
    expect(await names(other)).toEqual([]);
  });
});

describe("who may", () => {
  it("nothing moves for a secret nobody was given", async () => {
    const [guest, account] = await Promise.all([guestUser(), signedInUser()]);
    await canvasOf(guest, "Trip");
    const secret = await offer(guest);
    expect((await claim(account, `${secret}x`)).data).toBe(0);
    expect((await claim(account, guest.id)).data).toBe(0);
    expect((await claim(account, "")).data).toBe(0);
    expect(await names(guest)).toEqual(["Trip"]);
  });

  it("a ticket reaches only the guest it was given to", async () => {
    const [guest, bystander, stranger] = await Promise.all([guestUser(), guestUser(), signedInUser()]);
    await Promise.all([canvasOf(guest, "Trip"), canvasOf(bystander, "Not yours")]);
    await claim(stranger, await offer(guest));
    expect(await names(stranger)).toEqual(["Trip"]);
    expect(await names(bystander)).toEqual(["Not yours"]);
  });

  it("a guest can't claim, an account can't offer, and nobody can read the tickets", async () => {
    const [guest, other, account] = await Promise.all([guestUser(), guestUser(), signedInUser()]);
    await canvasOf(guest, "Trip");
    expect((await claim(other, await offer(guest))).error?.code).toBe("42501");
    expect((await account.client.rpc("offer_guest_canvases")).error?.code).toBe("42501");
    expect((await account.client.schema("private" as "public").from("guest_tickets").select()).error).not.toBeNull();
    expect(await names(guest)).toEqual(["Trip"]);
  });

  it("a guest that became an account keeps its canvases, whoever hands in its ticket", async () => {
    const [guest, account] = await Promise.all([guestUser(), signedInUser()]);
    await canvasOf(guest, "Trip");
    const secret = await offer(guest);
    await becomeAccount(guest);
    expect((await claim(account, secret)).data).toBe(0);
    expect((await claim(guest, secret)).data).toBe(0);
    expect(await names(guest)).toEqual(["Trip"]);
  });
});
