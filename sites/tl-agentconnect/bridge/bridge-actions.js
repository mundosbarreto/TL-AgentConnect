// The actions this site shares with other agent sites, through its action bridge.
// bridge/agent-manifest.json loads this module in the bridge frame, which has no
// itinerary page. So it reads the destination data and fetches the page's HTML for its
// facts. The action has the name the page's own action has (site-actions.js), so the
// network's instructions fit both.
import { ItineraryPage } from "../js/itinerary-page.js";
// Parsing a page needs the runtime's Trusted Types policy where the site turns them on.
import { trustedHtml } from "../runtime/trusted-types.js";

/**
 * Shares one read with the agent sites that call this site's network: the destination
 * guide with today's date and the page's facts.
 *
 * A partner's agent calls it from the partner's page, and the call runs here, in a
 * hidden frame on this site's origin. It shows only public demo facts, never the
 * visitor's itinerary: that lives on the page and stays local.
 */
class BridgeActions {
  /**
   * These reads only return fictional public demo data, so any agent site may call them.
   */
  static CALLERS = ["*"];

  /**
   * The site's page, next to this folder.
   */
  static PAGE = new URL("../index.html", import.meta.url).href;

  /**
   * Register the shared read with the bridge's registry.
   *
   * :param actions: The runtime registry facade with a register(definition) method.
   */
  static registerActions(actions) {
    actions.register(BridgeActions.guideAction());
  }

  /**
   * Describe the shared read of the destination guide and the page's facts.
   *
   * :return: The action definition.
   */
  static guideAction() {
    return {
      name: "get_destination_guide",
      description: "Read the Timor-Leste destination guide: every municipality's destination (region, suggested days, blurb and highlights), the service categories, and the partner agent sites (each partner's municipality, categories, what it shares and its site link), today's date and the home page's facts (demo note, how linking works, partner note, contact). It does not show the visitor's itinerary. All data is fictional demo data.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.CALLERS,
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: BridgeActions.readGuide,
    };
  }

  /**
   * Read the destination guide and the facts that only the page's HTML holds.
   *
   * :return: A promise of the state as plain JSON.
   */
  static async readGuide() {
    const page = await BridgeActions.readPage(BridgeActions.PAGE);
    return Object.assign(ItineraryPage.siteState(), {
      pageFacts: ItineraryPage.factsIn(page),
    });
  }

  /**
   * Fetch the site's page and parse it, so its facts can be read as on the page.
   *
   * :param url: The page's address.
   * :return: A promise of the parsed document, with links resolved against the page.
   * :raises Error: When there is no DOMParser, or the page cannot be read.
   */
  static async readPage(url) {
    // Check first: Node has fetch but no DOMParser, so a test never sends a real request.
    if (typeof DOMParser === "undefined") {
      throw new Error("Reading the site's page needs a browser.");
    }
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`The site's page answered ${response.status}.`);
    }
    const page = new DOMParser().parseFromString(trustedHtml(await response.text()), "text/html");
    // A parsed page resolves links against this frame's address. A base element makes
    // them resolve against the page's own address, as they do on the page.
    const base = page.createElement("base");
    base.href = url;
    page.head.prepend(base);
    return page;
  }
}

// The bridge calls the module's registerActions export.
export const registerActions = BridgeActions.registerActions;
