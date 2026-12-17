// Checks that the agentified site's network, manifest and actions work together.
// Run from the repository root (Node 22 does not accept a bare folder):
//   node --test "sites/tl-agentconnect/tests/*.test.mjs"
// These tests use the real runtime and the real page code, with a scripted model.
// They do not call an LLM provider, and they never fetch a partner site: the calls the
// concierge would make to atauro_guesthouse and atauro_tours stop at a stubbed
// resolveRemote, after the consent check.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { ActionRegistry } from "../runtime/actions.js";
import { AgentNetwork, validateNetwork } from "../runtime/kernel.js";
import { buildToolTable, dispatchToolCall, runAgent } from "../runtime/runner.js";
import { TraceBus } from "../runtime/trace.js";
import { DestinationData } from "../js/destination-data.js";
import { StubDocument } from "./stub_document.mjs";
import { StubParser } from "./stub_parser.mjs";
import { ScriptedModel } from "./scripted_model.mjs";

const NETWORK_NAME = "tl_agentconnect";
const GUIDE_ACTION = "get_destination_guide";
const ITINERARY_ACTION = "get_itinerary_state";
const IRREVERSIBLE_ACTION = "save_trip_proposal";
// The page's address in these tests. The DOM stand-in below uses it too: site.js gives
// its own dialog only to actions from the page's origin.
const BASE = "http://localhost:8080";
// The partner networks, exactly as the HOCON's tools list them.
const GUESTHOUSE_URL = "http://localhost:8081/atauro_guesthouse";
const TOURS_URL = "http://[::1]:8083/atauro_tours";
// Most characters one model call may send: the system prompt and every tool definition.
// The visitor pays for both on every call (the skill's references/network_design.md).
const CALL_BUDGET = 16000;

// Page scripts touch the DOM when they load, so give them a stand-in first.
// It knows the ids in index.html, so a mistyped id fails instead of passing silently.
globalThis.document = StubDocument.fromHtml(await readFile(new URL("../index.html", import.meta.url), "utf8"), `${BASE}/`);
const { registerActions } = await import("../site-actions.js");
// The reads this site shares with other agent sites through its action bridge.
const { registerActions: registerBridgeActions } = await import("../bridge/bridge-actions.js");
// The same module instance the actions use, so tests can read the page's itinerary.
const { App } = await import("../js/app.js");
// site.js boots the runtime only in a browser. Here it gives the dialog's words.
const { AssistantMount } = await import("../site.js");
// The stub document keeps the page's structure but no text. Give the page's facts the
// words index.html gives them, so the reads that quote them can be checked.
const FACT_TEXT = {
  "demo-note": "Demo site: every destination, price and partner is fictional demo data. Nothing is booked or paid.",
  "how-note": "How it works: each partner publishes an agent-manifest.json and a resolved agent network.",
  "partners-note": "Each partner is an independent website with its own agent network.",
  "contact-line": "TL AgentConnect · a Cognizant Open Agentic Web Challenge demo",
};
for (const [id, text] of Object.entries(FACT_TEXT)) {
  document.getElementById(id).textContent = text;
}
// All tests in this file share this one page and run in order, as in one browser tab.

/**
 * Integration checks for the agentified TL AgentConnect site.
 *
 * Each test builds the runtime objects the browser would build and drives them with a
 * ScriptedModel or direct tool calls. Partner calls stop at a stubbed resolveRemote:
 * an "allow" answer runs a fake partner session, a "decline" answer must send nothing.
 */
class AgentifiedSiteTest {
  /**
   * Read the published network and manifest.
   *
   * :return: An object with config, manifest and network.
   */
  static async load() {
    const config = JSON.parse(await readFile(new URL(`../${NETWORK_NAME}.network.json`, import.meta.url), "utf8"));
    const manifest = JSON.parse(await readFile(new URL("../agent-manifest.json", import.meta.url), "utf8"));
    return {
      config: config,
      manifest: manifest,
      network: new AgentNetwork(config, NETWORK_NAME),
    };
  }

  /**
   * Return the scope the site's actions are registered under.
   *
   * :return: The base and network name.
   */
  static scope() {
    return {
      base: BASE,
      network: NETWORK_NAME,
    };
  }

  /**
   * Create a registry with the site's actions registered.
   *
   * :return: The action registry.
   */
  static registry() {
    const registry = new ActionRegistry();
    registerActions({
      register: registry.register.bind(registry, AgentifiedSiteTest.scope()),
    });
    return registry;
  }

  /**
   * The per-message composition limits, as the engine sets them.
   *
   * :return: The composition state.
   */
  static composition() {
    return {
      remoteCalls: 0,
      peerCalls: new Map(),
      maxRemoteCalls: 4,
      maxCallsPerPeer: 1,
      agentCalls: 0,
      maxAgentCalls: 24,
      deadline: Date.now() + 90_000,
    };
  }

  /**
   * Build the runner context the engine would pass to runAgent.
   *
   * :param loaded: The result of load().
   * :param registry: The action registry.
   * :param model: The scripted model.
   * :param confirm: The confirmation callback, or undefined to leave it out.
   * :param extras: Overrides such as requestConsent and resolveRemote for partner calls.
   * :return: The runner context.
   */
  static context(loaded, registry, model, confirm, extras) {
    return {
      network: loaded.network,
      manifest: loaded.manifest,
      actions: registry,
      baseOrigin: BASE,
      displayOrigin: new URL(BASE).host,
      trace: new TraceBus(),
      isTop: true,
      frontMan: loaded.network.findFrontMan(),
      history: [],
      llm: model,
      slyData: {},
      composition: AgentifiedSiteTest.composition(),
      confirmWebsiteActions: confirm,
      ...(extras || {}),
    };
  }

  /**
   * Find an action's reference by name.
   *
   * :param registry: The action registry.
   * :param name: The action name.
   * :return: The action reference.
   * :raises Error: When no action with that name is registered.
   */
  static ref(registry, name) {
    for (const entry of registry.catalog(AgentifiedSiteTest.scope())) {
      if (entry.name === name) {
        return entry.ref;
      }
    }
    throw new Error(`Action ${name} is not registered.`);
  }

  /**
   * Approve every confirmation.
   *
   * :return: True.
   */
  static async approve() {
    return true;
  }

  /**
   * Decline every confirmation, as a visitor pressing "Don't save" would.
   *
   * :return: False.
   */
  static async decline() {
    return false;
  }

  /**
   * List the actions bridge/bridge-actions.js shares with other agent sites, by name.
   *
   * :return: A map of name to definition.
   */
  static sharedActions() {
    const definitions = [];
    registerBridgeActions({register: definitions.push.bind(definitions)});
    const byName = new Map();
    for (const definition of definitions) {
      byName.set(definition.name, definition);
    }
    return byName;
  }

  /**
   * Return the agent that calls a website action: the front agent if it lists
   * website_<name> in its tools, otherwise the first agent that does.
   *
   * :param loaded: The loaded network and manifest.
   * :param name: The action name, without "website_".
   * :return: The agent's name.
   * :raises AssertionError: When no agent lists the entry.
   */
  static agentFor(loaded, name) {
    const entry = `website_${name}`;
    const front = loaded.network.findFrontMan();
    if ((loaded.network.getAgentSpec(front).tools || []).includes(entry)) {
      return front;
    }
    for (const tool of loaded.config.tools) {
      if (tool.instructions && (tool.tools || []).includes(entry)) {
        return tool.name;
      }
    }
    assert.fail(`No agent lists ${entry} in its tools.`);
  }

  /**
   * Call one website tool as the agent that lists it would, through the runtime's tool table.
   *
   * :param name: The action name, without "website_".
   * :param args: The tool arguments.
   * :param confirm: The confirmation callback for irreversible actions.
   * :return: The receipt.
   */
  static async call(name, args, confirm) {
    const loaded = await AgentifiedSiteTest.load();
    const registry = AgentifiedSiteTest.registry();
    const ctx = AgentifiedSiteTest.context(loaded, registry, new ScriptedModel([]), confirm);
    const agent = AgentifiedSiteTest.agentFor(loaded, name);
    const table = await buildToolTable(ctx, loaded.network.getAgentSpec(agent), [], null);
    const entry = table.toolByName.get(`website_${name}`);
    assert.ok(entry, `website_${name} is not offered to ${agent}.`);
    return dispatchToolCall(ctx, entry, args, null, []);
  }

  /**
   * Call a website tool with every confirmation approved, and check that it ran.
   *
   * :param name: The action name, without "website_".
   * :param args: The tool arguments.
   * :return: The succeeded receipt.
   */
  static async run(name, args) {
    const receipt = await AgentifiedSiteTest.call(name, args, AgentifiedSiteTest.approve);
    assert.equal(receipt.status, "succeeded", JSON.stringify(receipt));
    return receipt;
  }

  /**
   * The published network validates, and the manifest keeps the required shape.
   */
  static async testNetworkAndManifest() {
    const loaded = await AgentifiedSiteTest.load();
    assert.deepEqual(validateNetwork(loaded.network).errors, []);
    const entry = loaded.manifest.networks[0];
    assert.equal(entry.name, NETWORK_NAME);
    assert.equal(entry.front_man, "tl_travel_concierge");
    assert.equal(entry.hocon, `./${NETWORK_NAME}.network.json`);
    assert.equal(loaded.manifest.llm_router.base_url, "https://api.otari.ai/api/v1");
    assert.equal(loaded.manifest.peer_policy.mode, "closed", "Keep peer_policy closed: the runtime then calls only the origins in allowed_peers.");
    assert.deepEqual(loaded.manifest.allowed_peers.sort(), ["http://[::1]:8083", "http://localhost:8081"].sort());
  }

  /**
   * The concierge calls the guide, the itinerary read, the builder and both partners,
   * by their exact network URLs, and the consent card names them from link_labels.
   * The builder changes the itinerary and contacts nobody.
   */
  static async testAgentTools() {
    const loaded = await AgentifiedSiteTest.load();
    const front = loaded.network.getAgentSpec(loaded.network.findFrontMan());
    for (const tool of [`website_${GUIDE_ACTION}`, `website_${ITINERARY_ACTION}`, "itinerary_builder", GUESTHOUSE_URL, TOURS_URL]) {
      assert.ok(front.tools.includes(tool), `The concierge does not list ${tool}.`);
    }
    assert.ok(!front.tools.includes("website_add_to_itinerary"), "The concierge must not change the itinerary itself.");
    const builder = loaded.network.getAgentSpec("itinerary_builder");
    assert.deepEqual(builder.tools.sort(), [
      "website_add_to_itinerary",
      "website_get_itinerary_state",
      "website_remove_from_itinerary",
      "website_save_trip_proposal",
    ].sort());
    const labels = loaded.config.link_labels;
    assert.equal(labels[GUESTHOUSE_URL], "Beloi Beach Guesthouse");
    assert.equal(labels[TOURS_URL], "Atauro Reef Tours");
  }

  /**
   * Private booking codes move only where the allow rules say: the concierge accepts
   * stay_code and tour_code back, shows both to the visitor, and sends only tour_code
   * on to a partner (so Atauro Reef Tours can cancel what it booked).
   */
  static async testSlyDataRules() {
    const loaded = await AgentifiedSiteTest.load();
    const front = loaded.network.getAgentSpec(loaded.network.findFrontMan());
    assert.deepEqual(front.allow.from_downstream.sly_data.sort(), ["stay_code", "tour_code"].sort());
    assert.deepEqual(front.allow.to_upstream.sly_data.sort(), ["stay_code", "tour_code"].sort());
    assert.deepEqual(front.allow.to_downstream.sly_data, ["tour_code"], "Only tour_code may go to a partner.");
    const builder = loaded.network.getAgentSpec("itinerary_builder");
    assert.ok(!builder.allow || !builder.allow.to_downstream, "The builder calls no partner, so it forwards nothing.");
  }

  /**
   * Every agentTools name is a registered, local-only action, and no action's description
   * or schema is still a TODO. Each write's description says to call it only when the
   * visitor asks, and the irreversible one says what to read first in the same turn.
   */
  static async testActionsMatchManifest() {
    const loaded = await AgentifiedSiteTest.load();
    const registry = AgentifiedSiteTest.registry();
    const registered = new Map();
    for (const entry of registry.catalog(AgentifiedSiteTest.scope())) {
      registered.set(entry.name, entry);
      const words = JSON.stringify([entry.description, entry.inputSchema]);
      assert.ok(!words.includes("TODO"), `The ${entry.name} action still has a TODO in its description or schema.`);
    }
    for (const name of loaded.manifest.actions.agentTools) {
      assert.ok(registered.has(name), `agentTools lists ${name}, but the page does not register it.`);
      assert.equal(registered.get(name).availability, "local-only");
      if (registered.get(name).effect === "write") {
        assert.ok(registered.get(name).description.includes("only when the visitor asks"), `The description of ${name} does not say to call it only when the visitor asks.`);
      }
    }
    assert.equal(registered.size, loaded.manifest.actions.agentTools.length);
    assert.ok(registered.get(IRREVERSIBLE_ACTION).description.includes("first call website_get_itinerary_state and wait for its result"));
  }

  /**
   * The bridge shares the guide read with every caller as public demo facts, with the
   * same name and input as the page's own action, and shares nothing else: the
   * visitor's itinerary stays on the page.
   */
  static async testSharedReadIsPublicOnly() {
    const loaded = await AgentifiedSiteTest.load();
    const page = new Map();
    for (const entry of AgentifiedSiteTest.registry().entries.values()) {
      page.set(entry.name, entry);
    }
    const shared = AgentifiedSiteTest.sharedActions();
    assert.deepEqual([...shared.keys()], [GUIDE_ACTION]);
    const guide = shared.get(GUIDE_ACTION);
    assert.equal(guide.effect, "read");
    assert.equal(guide.availability, "bridge");
    assert.deepEqual(guide.callerOrigins, ["*"], "The guide shares fictional public demo facts with any agent site.");
    assert.ok(loaded.manifest.actions.agentTools.includes(GUIDE_ACTION), "agentTools must list the shared read or partner agents never get it.");
    assert.ok(page.has(GUIDE_ACTION), "The page has no guide read, so the network's instructions may not fit it.");
    assert.deepEqual(guide.inputSchema, page.get(GUIDE_ACTION).inputSchema, "The shared read takes other input than the page's.");
    assert.ok(!shared.has(ITINERARY_ACTION), "The visitor's itinerary must never be shared.");
    // The bridge frame holds no page and no itinerary: without a browser's DOMParser
    // the shared read refuses rather than guessing, and with one it reads the page's
    // facts from the fetched HTML.
    await assert.rejects(guide.execute({}), /needs a browser/);
    const saved = {fetch: globalThis.fetch, parser: globalThis.DOMParser};
    const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
    globalThis.fetch = AgentifiedSiteTest.answerWith.bind(null, html);
    globalThis.DOMParser = StubParser;
    StubParser.fill = (page) => {
      for (const [id, text] of Object.entries(FACT_TEXT)) {
        const node = page.getElementById(id);
        if (node) node.textContent = text;
      }
    };
    let result = null;
    try {
      result = await guide.execute({});
    } finally {
      StubParser.fill = null;
      globalThis.fetch = saved.fetch;
      if (saved.parser === undefined) {
        delete globalThis.DOMParser;
      } else {
        globalThis.DOMParser = saved.parser;
      }
    }
    assert.equal(result.destinations.length, DestinationData.DESTINATIONS.length);
    assert.ok(result.demoNote.includes("fictional demo data"));
    assert.match(result.pageFacts.demo.text, /fictional demo data/);
  }

  /**
   * Answer a fetch of the page with its HTML.
   *
   * :param html: The page's HTML.
   * :param url: The address fetched.
   * :return: The response.
   */
  static async answerWith(html, url) {
    if (String(url).endsWith("/index.html")) {
      return new Response(html, {status: 200});
    }
    return new Response("Not found", {status: 404});
  }

  /**
   * The raw text of each tool message the runtime sent back on a call. Partner tools
   * return plain strings, not receipts, so toolResults()' JSON.parse does not fit them.
   *
   * :param model: The scripted model.
   * :param index: The zero-based call number.
   * :return: The tool messages' contents.
   */
  static toolTexts(model, index) {
    const texts = [];
    for (const message of model.calls[index].messages) {
      if (message.role === "tool") {
        texts.push(message.content);
      }
    }
    return texts;
  }

  /**
   * The guide read returns every municipality's destination, the service categories,
   * the partners with where they are and what they cover, today and the page's facts,
   * all labeled demo data.
   */
  static async testGuideRead() {
    const receipt = await AgentifiedSiteTest.run(GUIDE_ACTION, {});
    const guide = receipt.result;
    // One destination per municipality, so the concierge can answer for anywhere.
    assert.equal(guide.destinations.length, DestinationData.DESTINATIONS.length);
    const municipalities = new Set(guide.destinations.map((entry) => entry.municipality));
    for (const region of ["Dili", "Atauro", "Baucau", "Ainaro", "Oecusse", "Lautem"]) {
      assert.ok(municipalities.has(region), `The guide has no destination in ${region}.`);
    }
    assert.deepEqual(guide.serviceCategories, DestinationData.CATEGORIES);
    const atauro = guide.destinations.find((entry) => entry.id === "atauro");
    assert.equal(atauro.name, "Atauro Island");
    assert.deepEqual(atauro.partnerAgents, ["Beloi Beach Guesthouse", "Atauro Reef Tours"]);
    assert.equal(guide.partners.length, 2);
    for (const partner of guide.partners) {
      // The concierge matches on these fields, so every partner needs them.
      assert.ok(partner.municipality, `${partner.name} has no municipality.`);
      assert.ok(partner.categories.length > 0, `${partner.name} lists no categories.`);
      assert.ok(partner.categories.every((entry) => guide.serviceCategories.includes(entry)), `${partner.name} lists a category the taxonomy does not know.`);
      assert.ok(partner.siteUrl.length > 0, "A partner card needs its site link: the concierge gives it to the visitor.");
    }
    assert.equal(guide.partners[0].municipality, "Atauro");
    assert.deepEqual(guide.partners[0].categories, ["accommodation"]);
    assert.ok(guide.demoNote.includes("fictional demo data"));
    assert.ok(guide.pageFacts.demo.text.length > 0, "The page's demo note did not reach the read.");
  }

  /**
   * Add, read and remove an itinerary item through the builder's tools, as the
   * concierge would ask it to.
   */
  static async testItineraryTools() {
    const added = await AgentifiedSiteTest.run("add_to_itinerary", {
      title: "2 nights at Beloi Beach Guesthouse",
      detail: "Garden Room, 2 guests, quoted demo rate",
      estimatedCost: 132,
    });
    assert.equal(added.result.ok, true, added.result.reason);
    const item = added.result.itinerary.items.find((entry) => entry.title === "2 nights at Beloi Beach Guesthouse");
    assert.ok(item, "The added item is missing from the itinerary.");
    assert.equal(item.estimatedCost, 132);

    const state = await AgentifiedSiteTest.run(ITINERARY_ACTION, {});
    assert.ok(state.result.items.some((entry) => entry.id === item.id));
    assert.ok(state.result.totalEstimate >= 132);

    const removed = await AgentifiedSiteTest.run("remove_from_itinerary", {id: item.id});
    assert.equal(removed.result.ok, true, removed.result.reason);
    assert.ok(!removed.result.itinerary.items.some((entry) => entry.id === item.id));

    const duplicate = await AgentifiedSiteTest.run("add_to_itinerary", {title: "Dup check item"});
    const again = await AgentifiedSiteTest.call("add_to_itinerary", {title: "Dup check item"}, AgentifiedSiteTest.approve);
    assert.equal(again.result.ok, false);
    assert.match(again.result.reason, /already on your itinerary/);
    await AgentifiedSiteTest.run("remove_from_itinerary", {id: duplicate.result.itinerary.items.at(-1).id});
  }

  /**
   * Saving a proposal runs only after the visitor confirms: a decline saves nothing,
   * an approve saves once, and an empty itinerary refuses before any dialog.
   */
  static async testSaveProposalNeedsConfirmation() {
    await AgentifiedSiteTest.run("add_to_itinerary", {title: "Reef snorkel morning", estimatedCost: 60});
    const before = App.page.savedProposal;

    // Declining the dialog runs nothing, as pressing "Don't save" does.
    const declined = await AgentifiedSiteTest.call(IRREVERSIBLE_ACTION, {}, AgentifiedSiteTest.decline);
    assert.equal(declined.status, "cancelled");
    assert.equal(App.page.savedProposal, before, "A declined save still wrote a proposal.");

    // With no confirmation handler the runtime must not offer the tool at all.
    const loaded = await AgentifiedSiteTest.load();
    const registry = AgentifiedSiteTest.registry();
    const unconfirmed = AgentifiedSiteTest.context(loaded, registry, new ScriptedModel([]), undefined);
    const agent = AgentifiedSiteTest.agentFor(loaded, IRREVERSIBLE_ACTION);
    const table = await buildToolTable(unconfirmed, loaded.network.getAgentSpec(agent), [], null);
    assert.ok(!table.toolByName.has(`website_${IRREVERSIBLE_ACTION}`), "The save tool must be hidden without a confirmation handler.");

    // Approving saves the proposal the dialog described.
    const content = AssistantMount.dialogContent({
      action: IRREVERSIBLE_ACTION,
      origin: new URL(BASE).origin,
      effect: "irreversible",
      arguments: {},
    });
    assert.equal(content.refusal, undefined, JSON.stringify(content));
    assert.match(content.details["Items"], /Reef snorkel morning/);
    const saved = await AgentifiedSiteTest.run(IRREVERSIBLE_ACTION, {});
    assert.equal(saved.result.ok, true, saved.result.reason);
    assert.match(saved.result.proposal.id, /^TLP-/);
    assert.equal(saved.result.proposal.items.some((entry) => entry.title === "Reef snorkel morning"), true);
    assert.equal(App.page.savedProposal.id, saved.result.proposal.id);

    // An empty itinerary refuses before a dialog could open: reviewDetails turns the
    // page's own check into the refusal, and the action returns the same reason.
    const emptied = new (Object.getPrototypeOf(App.page).constructor)(document);
    App.page.items = [];
    App.page.savedProposal = null;
    const refused = AssistantMount.reviewDetails(IRREVERSIBLE_ACTION, {});
    assert.match(refused.refusal, /empty/);
    const receipt = await AgentifiedSiteTest.call(IRREVERSIBLE_ACTION, {}, AgentifiedSiteTest.approve);
    assert.equal(receipt.result.ok, false);
    assert.match(receipt.result.reason, /empty/);
    void emptied;
  }

  /**
   * The concierge answers from the guide read: a scripted run calls the read tool, gets
   * the state back and replies, all inside one model-call budget.
   *
   * :param t: The test context from node:test.
   */
  static async testFrontAgentGroundedRun(t) {
    const loaded = await AgentifiedSiteTest.load();
    const registry = AgentifiedSiteTest.registry();
    const model = new ScriptedModel([
      {tool: `website_${GUIDE_ACTION}`, arguments: {}},
      {text: "Atauro Island is the snorkelling pick: 2 to 3 days."},
    ]);
    const ctx = AgentifiedSiteTest.context(loaded, registry, model, AgentifiedSiteTest.approve);
    const result = await runAgent(ctx, ctx.frontMan, "Where should I go?", null, []);
    assert.ok(model.toolNames(0).includes(`website_${GUIDE_ACTION}`));
    assert.equal(model.toolResults(1)[0].status, "succeeded");
    assert.equal(model.toolResults(1)[0].result.destinations.length, DestinationData.DESTINATIONS.length);
    assert.match(result.text, /Atauro/);
    // Every model call sends the system prompt (the instructions and the runtime's
    // notes) and every tool's definition, so both count toward one budget.
    const sent = model.calls[0];
    const prompt = sent.messages[0].content.length;
    const tools = JSON.stringify(sent.tools).length;
    t.diagnostic(`Each model call sends ${prompt} characters of system prompt and ${tools} of tool definitions.`);
    assert.ok(prompt + tools <= CALL_BUDGET, `Each model call sends ${prompt + tools} characters, more than ${CALL_BUDGET}. Shorten the instructions or the tool descriptions.`);
  }

  /**
   * A partner call asks consent first: declining sends nothing to the partner and the
   * agent is told to proceed without it.
   */
  static async testPartnerCallNeedsConsent() {
    const loaded = await AgentifiedSiteTest.load();
    const registry = AgentifiedSiteTest.registry();
    const model = new ScriptedModel([
      {tool: "atauro_guesthouse", arguments: {request: "What rooms are free 2026-12-05 to 2026-12-07 for 2 guests, and what do they cost?"}},
      {text: "The guesthouse did not answer, so I could not check rooms."},
    ]);
    const asked = [];
    const ctx = AgentifiedSiteTest.context(loaded, registry, model, AgentifiedSiteTest.approve, {
      requestConsent: async (info) => {
        asked.push(info);
        return "decline";
      },
      // The partner is never fetched: a call here means consent came after contact.
      resolveRemote: async () => {
        throw new Error("The partner was contacted before consent.");
      },
    });
    const result = await runAgent(ctx, ctx.frontMan, "Find me a room on Atauro.", null, []);
    assert.equal(asked.length, 1, "The consent card was not asked exactly once.");
    assert.equal(asked[0].kind, "network");
    assert.equal(asked[0].peerOrigin, "localhost:8081");
    assert.equal(asked[0].peerLabel, "Beloi Beach Guesthouse", "The card must name the partner from link_labels.");
    const toolResult = AgentifiedSiteTest.toolTexts(model, 1)[0];
    assert.match(toolResult, /declined to contact localhost:8081/, "A declined call must tell the agent to proceed without the partner.");
    assert.match(result.text, /did not answer|could not/i);
  }

  /**
   * After an "allow", the partner's request goes with only the sly_data the concierge's
   * rules forward, and the stay_code the partner returns joins the chat's private data
   * without reaching the model's text.
   */
  static async testPartnerCallAfterConsent() {
    const loaded = await AgentifiedSiteTest.load();
    const registry = AgentifiedSiteTest.registry();
    const model = new ScriptedModel([
      {tool: "atauro_guesthouse", arguments: {request: "Room for 2 guests, 2026-12-05 to 2026-12-07."}},
      {text: "The guesthouse quotes $132 for two nights."},
    ]);
    let sent = null;
    const ctx = AgentifiedSiteTest.context(loaded, registry, model, AgentifiedSiteTest.approve, {
      requestConsent: async () => "allow",
      resolveRemote: async (url) => {
        assert.equal(url, GUESTHOUSE_URL);
        return {
          invoke: async (request) => {
            sent = request;
            return {
              result: "The Garden Room is free: $66 a night, $132 for two nights, all demo rates.",
              slyData: {stay_code: "BB-TEST1", other_secret: "kept"},
            };
          },
        };
      },
    });
    // The chat's private data before the call: a code to send back, one to keep, and one
    // no rule covers.
    ctx.slyData = {tour_code: "AT-T6FY", stay_code: "BB-OLD1", unnamed: "hidden"};
    const result = await runAgent(ctx, ctx.frontMan, "Ask the guesthouse about a room.", null, []);
    assert.ok(sent, "resolveRemote was never invoked.");
    assert.equal(sent.user_message.text, "Room for 2 guests, 2026-12-05 to 2026-12-07.");
    // to_downstream forwards tour_code only: stay_code and unlisted keys stay behind.
    assert.deepEqual(sent.sly_data, {tour_code: "AT-T6FY"});
    // from_downstream accepts stay_code but not unlisted keys such as other_secret.
    assert.equal(ctx.slyData.stay_code, "BB-TEST1");
    assert.ok(!("other_secret" in ctx.slyData), "An unlisted sly_data field reached the caller.");
    assert.match(AgentifiedSiteTest.toolTexts(model, 1)[0], /Garden Room|132/);
    assert.match(result.text, /132/);
  }

  /**
   * The runtime's one-call-per-partner limit: a second call to the same partner in one
   * message is skipped without another consent card or any contact.
   */
  static async testOneCallPerPartnerPerMessage() {
    const loaded = await AgentifiedSiteTest.load();
    const registry = AgentifiedSiteTest.registry();
    const model = new ScriptedModel([
      {tool: "atauro_guesthouse", arguments: {request: "Rooms for 2 guests?"}},
      {tool: "atauro_guesthouse", arguments: {request: "And breakfast too?"}},
      {text: "I got the rooms; the second ask was skipped."},
    ]);
    let consents = 0;
    let sessions = 0;
    const ctx = AgentifiedSiteTest.context(loaded, registry, model, AgentifiedSiteTest.approve, {
      requestConsent: async () => {
        consents += 1;
        return "allow";
      },
      resolveRemote: async () => {
        sessions += 1;
        return {
          invoke: async () => ({result: "Rooms listed.", slyData: {}}),
        };
      },
    });
    await runAgent(ctx, ctx.frontMan, "Ask the guesthouse twice.", null, []);
    assert.equal(consents, 1, "The skipped call still asked for consent.");
    assert.equal(sessions, 1, "The skipped call still contacted the partner.");
    // Tool messages accumulate, so the second call's result is the last one in history.
    assert.match(AgentifiedSiteTest.toolTexts(model, 2).at(-1), /already consulted/, "The second call to one partner in a message was not skipped.");
  }
}

test("the published network validates and the manifest matches", AgentifiedSiteTest.testNetworkAndManifest);
test("the concierge reaches both partners and the builder; the builder contacts nobody", AgentifiedSiteTest.testAgentTools);
test("private booking codes move only where the sly_data rules say", AgentifiedSiteTest.testSlyDataRules);
test("every agentTools action is registered, described and local", AgentifiedSiteTest.testActionsMatchManifest);
test("the bridge shares the guide read publicly and the itinerary never", AgentifiedSiteTest.testSharedReadIsPublicOnly);
test("the guide read returns labeled demo data with partner links", AgentifiedSiteTest.testGuideRead);
test("itinerary items add, read and remove through the builder's tools", AgentifiedSiteTest.testItineraryTools);
test("saving a proposal needs confirmation and refuses an empty itinerary", AgentifiedSiteTest.testSaveProposalNeedsConfirmation);
test("the concierge answers from the guide read inside the call budget", AgentifiedSiteTest.testFrontAgentGroundedRun);
test("a partner call asks consent first and a decline sends nothing", AgentifiedSiteTest.testPartnerCallNeedsConsent);
test("an allowed partner call forwards only the allowed sly_data", AgentifiedSiteTest.testPartnerCallAfterConsent);
test("the second call to one partner in a message is skipped", AgentifiedSiteTest.testOneCallPerPartnerPerMessage);
