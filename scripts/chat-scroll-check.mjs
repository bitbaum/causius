// Actual authenticated MatterWorkspace with synthetic API responses. No model
// call, customer matter or production origin is used by this regression.
import assert from "node:assert/strict";
export async function run({ page, base, userId }) {
  assert.ok(["localhost", "127.0.0.1"].includes(new URL(base).hostname));
  const matter = {
    id: "scroll-regression",
    role: "owner",
    sees: "full",
    status: "open",
    jurisdiction: "CH",
    core: {
      title: "Synthetic scrolling check",
      summary: "",
      area: "",
      facts: [],
      hide: [],
    },
    participants: [{ sub: userId, role: "owner", alias: "Owner" }],
    events: [
      {
        id: 1,
        at: new Date().toISOString(),
        kind: "message",
        actor: userId,
        role: "user",
        text: "A synthetic question.",
      },
      {
        id: 2,
        at: new Date().toISOString(),
        kind: "message",
        actor: "agent",
        role: "assistant",
        text: "A synthetic paragraph with no legal or personal content.\n\n".repeat(
          90,
        ),
      },
    ],
    items: [],
    approvals: [],
    documents: [],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  // The app's contract: a message starts a turn, the page shows the stage the
  // server reports and polls until the turn is gone and the answer is there.
  let pending;
  let turn = null;
  let events = matter.events;
  let reads = 0;
  await page.route("**/api/matters/scroll-regression", (route) => {
    reads++;
    return route.fulfill({ json: { matter: { ...matter, events }, turn } });
  });
  await page.route("**/api/matters/scroll-regression/messages", (route) => {
    pending = route;
  });
  // Following the thread and touch momentum both move the page for a moment;
  // a position is only worth reading once it has stopped.
  const settle = async (why) => {
    const top = () => page.evaluate(() => document.scrollingElement.scrollTop);
    let stable = 0,
      last = await top();
    for (let attempt = 0; stable < 3 && attempt < 40; attempt++) {
      await page.waitForTimeout(100);
      const current = await top();
      stable = Math.abs(current - last) < 1 ? stable + 1 : 0;
      last = current;
    }
    assert.ok(stable >= 3, why);
  };
  for (const width of [390, 1280]) {
    pending = null;
    turn = null;
    events = matter.events;
    await page.setViewportSize({ width, height: 844 });
    await page.goto(`${base}/de/matters/scroll-regression`);
    await page.locator(".ck-input").waitFor();
    await page.locator(".ck-input").fill("Synthetic follow-up question.");
    await page.locator(".ck-input").press("Enter");
    await page.locator(".ck-live").waitFor();
    for (let attempt = 0; !pending && attempt < 50; attempt++)
      await page.waitForTimeout(20);
    assert.ok(pending, "the real workspace sent through its message route");
    const position = () =>
      page.evaluate(() => document.scrollingElement.scrollTop);
    await settle("the page comes to rest at the newest message");
    const bottom = await position();
    await page.mouse.move(width / 2, 400);
    await page.mouse.wheel(0, -480);
    await page.waitForTimeout(200);
    const reading = await position();
    assert.ok(
      reading < bottom - 200,
      `Causius ${width}: upward scroll reaches the page`,
    );
    const status = await page.locator(".ck-live").textContent();
    // The server moves the turn to its next stage; the line under the thread
    // must change and the reader must stay where they are.
    turn = { status: "running", stage: "drafting" };
    events = [
      ...matter.events,
      {
        id: 3,
        at: new Date().toISOString(),
        kind: "message",
        actor: userId,
        role: "user",
        text: "Synthetic follow-up question.",
      },
    ];
    await pending.fulfill({ json: { turn } });
    await page.waitForFunction(
      (previous) =>
        document.querySelector(".ck-live")?.textContent !== previous,
      status,
      { timeout: 6500 },
    );
    assert.ok(
      Math.abs((await position()) - reading) < 4,
      `Causius ${width}: working status preserves reading position`,
    );
    if (width === 390) {
      const cdp = await page.context().newCDPSession(page);
      await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: true });
      const beforeTouch = await position();
      await cdp.send("Input.dispatchTouchEvent", {
        type: "touchStart",
        touchPoints: [{ x: 195, y: 180 }],
      });
      for (let y = 210; y <= 570; y += 30) {
        await cdp.send("Input.dispatchTouchEvent", {
          type: "touchMove",
          touchPoints: [{ x: 195, y }],
        });
        await page.waitForTimeout(25);
      }
      await cdp.send("Input.dispatchTouchEvent", {
        type: "touchEnd",
        touchPoints: [],
      });
      await page.waitForTimeout(500);
      assert.ok(
        (await position()) < beforeTouch - 100,
        "Causius phone: upward touch remains free",
      );
      await cdp.detach();
    }
    await settle("touch momentum settles before testing answer completion");
    const beforeAnswer = await position();
    events = [
      ...events,
      {
        id: 4,
        at: new Date().toISOString(),
        kind: "message",
        actor: "agent",
        role: "assistant",
        text: "Synthetic completed answer.",
      },
    ];
    turn = null;
    await page.locator(".ck-live").waitFor({ state: "detached" });
    await page.waitForTimeout(250);
    assert.ok(
      Math.abs((await position()) - beforeAnswer) < 4,
      `Causius ${width}: answer completion preserves reading position (${beforeAnswer} -> ${await position()})`,
    );
    const settled = reads;
    await page.evaluate(() => {
      localStorage.setItem(
        "causius.model.pick.v1",
        JSON.stringify("synthetic-model"),
      );
      window.dispatchEvent(new Event("storage"));
    });
    await page.waitForTimeout(200);
    assert.equal(
      reads,
      settled,
      "a finished turn stops polling, and a model change does not reload the conversation",
    );
    console.log(
      `PASS actual Causius matter workspace at ${width}px: upward scroll, working status and completed answer${width === 390 ? ", touch swipe" : ""}`,
    );
  }
  await checkDraftAndRoom({ page, base, userId, matter });
}

/**
 * On the rendered page: "Rewrite in <language>" sits beside a closed draft and
 * never offers the draft's own language (one English, one German draft), and
 * the dispute room (off in production) shows its one next button, at phone and
 * desktop width. The marketplace shows its pillars in every language.
 */
async function checkDraftAndRoom({ page, base, userId, matter }) {
  const id = "draft-room-regression";
  const at = new Date().toISOString();
  await page.route(`**/api/matters/${id}`, (route) =>
    route.fulfill({
      json: {
        matter: {
          ...matter,
          id,
          events: matter.events.slice(0, 1),
          participants: [{ sub: userId, role: "owner", alias: "Owner" }],
          documents: [
            { id: "draft-1", name: "Synthetic reply", mime: "text/plain", origin: "draft", language: "en", size: 10, createdAt: at },
            { id: "draft-2", name: "Synthetische Antwort", mime: "text/plain", origin: "draft", language: "de", size: 10, createdAt: at },
          ],
        },
        room: { pending: false, canInvite: true, shared: false },
        turn: null,
      },
    }),
  );
  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto(`${base}/de/matters/${id}`);
    const rewrite = page.getByRole("button", { name: /^Auf Deutsch umschreiben$/ });
    const rewriteGerman = page.getByRole("button", { name: /^Auf Français umschreiben$/ });
    const invite = page.getByRole("button", { name: "Fachperson einladen", exact: true });
    for (const [what, button] of [["rewrite", rewrite], ["German draft's rewrite", rewriteGerman], ["invite", invite]]) {
      await button.waitFor();
      await button.scrollIntoViewIfNeeded();
      const box = await button.boundingBox();
      assert.ok(
        box && box.x >= 0 && box.x + box.width <= width,
        `Causius ${width}: the ${what} button is inside the screen`,
      );
    }
    assert.equal(
      await page.getByRole("button", { name: "Synthetic reply", exact: true }).getAttribute("aria-expanded"),
      "false",
      `Causius ${width}: the rewrite button shows while the draft is closed`,
    );
    assert.ok(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      `Causius ${width}: no sideways scroll`,
    );
    assert.ok(
      !/Switzerland/i.test(await page.locator("main").innerText()),
      `Causius ${width}: the jurisdiction is named in German`,
    );
    console.log(`PASS draft row and dispute room at ${width}px`);
  }
  const pillars = {
    en: "Open access, verifiable trust.",
    de: "Offener Zugang, prüfbares Vertrauen.",
    fr: "Accès ouvert, confiance vérifiable.",
    it: "Accesso aperto, fiducia verificabile.",
  };
  await page.setViewportSize({ width: 390, height: 844 });
  for (const [locale, title] of Object.entries(pillars)) {
    await page.goto(`${base}/${locale}/helpers`);
    await page.getByRole("heading", { name: title, exact: true }).waitFor();
  }
  console.log("PASS marketplace pillars in four languages");
}
