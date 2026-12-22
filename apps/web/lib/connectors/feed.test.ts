import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { archiveCards, feedWatch, unarchiveCards, type AppChannel, type CardSource } from "./feed";

const feedText = (...titles: string[]) =>
  JSON.stringify({
    v: 1,
    source: { id: "ideator-local", name: "Ideator Local" },
    cards: titles.map((title) => ({ ref: title, title, rev: "r1", blocks: [] })),
  });

/** The app's message handler: every ask waits until the test answers it. */
function fakeApp() {
  const asks: { message: unknown; answer(reply: unknown): Promise<unknown>; reject(): Promise<unknown> }[] = [];
  const channel: AppChannel = {
    postMessage: (message) =>
      new Promise((resolve, reject) => {
        const settle = () => vi.advanceTimersByTimeAsync(0);
        asks.push({ message, answer: (reply) => (resolve(reply), settle()), reject: () => (reject(new Error("no")), settle()) });
      }),
  };
  return { asks, source: { kind: "app", app: channel } as CardSource };
}

function watching(source: CardSource) {
  const watch = feedWatch(source);
  const leave = watch.subscribe(() => {});
  return { watch, leave, titles: () => watch.get().feed?.cards.map((c) => c.title), status: () => watch.get().status };
}

beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("the cards from the app the page runs in (NEW-89)", () => {
  it("is connecting until the first feed, then asks for the version after the one it got", async () => {
    const { asks, source } = fakeApp();
    const map = watching(source);
    expect(map.status()).toBe("connecting");
    expect(asks.map((a) => a.message)).toEqual([{ call: "cards", after: null }]);

    await asks[0].answer({ version: 7, feed: feedText("one") });
    expect(map.status()).toBe("online");
    expect(map.titles()).toEqual(["one"]);
    expect(asks.at(-1)!.message).toEqual({ call: "cards", after: 7 });

    await asks[1].answer({ version: 8, feed: feedText("one", "two") });
    expect(map.titles()).toEqual(["one", "two"]);
    expect(asks.at(-1)!.message).toEqual({ call: "cards", after: 8 });
    expect(asks).toHaveLength(3);
  });

  it("backs off and asks afresh after a rejected ask, or an answer that is none", async () => {
    const { asks, source } = fakeApp();
    const map = watching(source);
    await asks[0].answer({ version: 1, feed: feedText("one") });
    await asks[1].reject();
    expect(map.status()).toBe("offline");
    expect(map.titles()).toEqual(["one"]);

    await vi.advanceTimersByTimeAsync(1999);
    expect(asks).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(1);
    expect(asks[2].message).toEqual({ call: "cards", after: null });

    await asks[2].answer(null);
    await vi.advanceTimersByTimeAsync(3999);
    expect(asks).toHaveLength(3);
    await vi.advanceTimersByTimeAsync(1);
    await asks[3].answer({ version: 1, feed: feedText("one") });
    expect(map.status()).toBe("online");
  });

  it("drops a malformed feed with a warning and asks for the next version", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { asks, source } = fakeApp();
    const map = watching(source);
    await asks[0].answer({ version: 1, feed: feedText("one") });
    await asks[1].answer({ version: 2, feed: "{not json" });
    await asks[2].answer({ version: 3, feed: JSON.stringify({ v: 2 }) });
    expect(warn).toHaveBeenCalledTimes(2);
    expect(map.status()).toBe("online");
    expect(map.titles()).toEqual(["one"]);
    expect(asks[3].message).toEqual({ call: "cards", after: 3 });
  });

  it("stops asking once the last subscriber has left, and ignores the answer still waited for", async () => {
    const { asks, source } = fakeApp();
    const map = watching(source);
    map.leave();
    await vi.advanceTimersByTimeAsync(1000);
    await asks[0].answer({ version: 1, feed: feedText("late") });
    expect(asks).toHaveLength(1);
    expect(map.watch.get()).toEqual({ status: "connecting", feed: null });

    watching(source);
    expect(asks[1].message).toEqual({ call: "cards", after: null });
  });

  it("sends a move as the bridge's body and reads the reply", async () => {
    const { asks, source } = fakeApp();
    const archived = archiveCards(source, ["a", "b"]);
    expect(asks[0].message).toEqual({ call: "archive", body: '{"refs":["a","b"]}' });
    await asks[0].answer('{"archived":["a"],"refused":[{"ref":"b","why":"missing"}]}');
    expect(await archived).toEqual({ refused: ["b"] });

    const unarchived = unarchiveCards(source, [{ ref: "a", to: "backlog" }]);
    expect(asks[1].message).toEqual({ call: "unarchive", body: '{"cards":[{"ref":"a","to":"backlog"}]}' });
    await asks[1].answer('{"unarchived":["a"],"refused":[]}');
    expect(await unarchived).toEqual({ refused: [] });
  });

  it("reads a null reply, a rejection or a reply that doesn't parse as a move to ask again", async () => {
    const { asks, source } = fakeApp();
    for (const settle of [() => asks.at(-1)!.answer(null), () => asks.at(-1)!.reject(), () => asks.at(-1)!.answer("{not json")]) {
      for (const move of [() => archiveCards(source, ["a"]), () => unarchiveCards(source, [{ ref: "a", to: "current" }])]) {
        const moved = move();
        await settle();
        expect(await moved).toBeNull();
      }
    }
  });
});

describe("the cards from a loopback bridge (NEW-77)", () => {
  class FakeEventSource {
    static readonly CLOSED = 2;
    static readonly all: FakeEventSource[] = [];
    readyState = 0;
    closed = false;
    onerror: (() => void) | null = null;
    #cards: ((e: { data: string }) => void) | null = null;
    constructor(readonly url: string) {
      FakeEventSource.all.push(this);
    }
    addEventListener(_type: "cards", listener: (e: { data: string }) => void) {
      this.#cards = listener;
    }
    close() {
      this.closed = true;
    }
    send(data: string) {
      this.#cards!({ data });
    }
    fail(readyState: number) {
      this.readyState = readyState;
      this.onerror!();
    }
  }
  const bridge: CardSource = { kind: "loopback", base: "http://127.0.0.1:55340" };

  it("listens to the event stream, and opens another only when this one is closed", async () => {
    vi.stubGlobal("EventSource", FakeEventSource);
    const map = watching(bridge);
    const [stream] = FakeEventSource.all;
    expect(stream.url).toBe("http://127.0.0.1:55340/v1/events");
    stream.send(feedText("one"));
    expect(map.status()).toBe("online");
    expect(map.titles()).toEqual(["one"]);

    stream.fail(0);
    expect(map.status()).toBe("offline");
    await vi.advanceTimersByTimeAsync(60000);
    expect(FakeEventSource.all).toHaveLength(1);

    stream.fail(FakeEventSource.CLOSED);
    expect(stream.closed).toBe(true);
    await vi.advanceTimersByTimeAsync(2000);
    expect(FakeEventSource.all).toHaveLength(2);

    map.leave();
    await vi.advanceTimersByTimeAsync(1000);
    expect(FakeEventSource.all[1].closed).toBe(true);
  });

  it("posts a move to the bridge, and reads a refused request as a move to ask again", async () => {
    const fetch = vi.fn(async () => Response.json({ archived: [], refused: [{ ref: "a", why: "stayed" }] }));
    vi.stubGlobal("fetch", fetch);
    expect(await archiveCards(bridge, ["a"])).toEqual({ refused: ["a"] });
    expect(fetch).toHaveBeenCalledWith("http://127.0.0.1:55340/v1/archive", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: '{"refs":["a"]}',
    });

    fetch.mockResolvedValueOnce(new Response(null, { status: 502 }));
    expect(await unarchiveCards(bridge, [{ ref: "a", to: "current" }])).toBeNull();
  });
});
