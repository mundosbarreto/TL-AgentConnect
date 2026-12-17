// Registers this website's operations with the agent runtime.
// agent-manifest.json loads this module through "actions.module". Only the names in
// "actions.agentTools" become model tools, called website_<name>.
//
// Each action wraps a method the itinerary page already uses, so the assistant and the
// manual UI share one set of rules. The runtime validates arguments against inputSchema
// before execute runs, and asks the visitor to confirm "irreversible" actions first.
import { App } from "./js/app.js";

/**
 * Describes the site's operations as actions the agents can call.
 */
class SiteActions {
  /**
   * Register every site action with the runtime.
   *
   * :param actions: The runtime registry facade with a register(definition) method.
   */
  static registerActions(actions) {
    actions.register(SiteActions.guideAction());
    actions.register(SiteActions.itineraryAction());
    actions.register(SiteActions.addItemAction());
    actions.register(SiteActions.removeItemAction());
    actions.register(SiteActions.saveProposalAction());
  }

  /**
   * The destination guide read: destinations, partner sites, today's date and the
   * page's facts. Shared with other agent sites through the bridge too
   * (bridge/bridge-actions.js).
   *
   * :return: The action definition.
   */
  static guideAction() {
    return {
      name: "get_destination_guide",
      description: "Read the Timor-Leste destination guide: every municipality's destination (region, suggested days, blurb and highlights), the service categories, and the partner agent sites (each partner's municipality, categories, what it shares and its site link), today's date and the home page's facts (demo note, how linking works, partner note, contact). Call it before answering about destinations or partners, and again in each turn that needs it: all data is fictional demo data.",
      effect: "read",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: SiteActions.readGuide,
    };
  }

  static readGuide() {
    const state = App.page.readState();
    return {
      today: state.today,
      serviceCategories: state.serviceCategories,
      destinations: state.destinations,
      partners: state.partners,
      pageFacts: state.pageFacts,
      demoNote: state.demoNote,
    };
  }

  /**
   * The itinerary read: items, count, estimate, version and the saved proposal.
   *
   * :return: The action definition.
   */
  static itineraryAction() {
    return {
      name: "get_itinerary_state",
      description: "Read the visitor's itinerary: items with their ids, titles, details and estimated costs, the item count, the total estimate, the list version and the proposal last saved on this page. Call it before changing the itinerary, and again in each turn that needs it: the visitor can also edit the page.",
      effect: "read",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: SiteActions.readItinerary,
    };
  }

  static readItinerary() {
    return Object.assign({ok: true}, App.page.itineraryState(), {
      savedProposal: App.page.savedProposal,
    });
  }

  /**
   * Add an itinerary item. Undoable on the page, so it runs without a dialog.
   *
   * :return: The action definition.
   */
  static addItemAction() {
    return {
      name: "add_to_itinerary",
      description: "Call it only when the visitor asks or agrees to the item, with a short title such as \"2 nights at Beloi Beach Guesthouse\". Add one item to the visible itinerary. Returns the updated itinerary with its new version, or ok false with a reason. Does not book anything.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["title"],
        properties: {
          title: {
            type: "string",
            maxLength: 80,
            description: "A short title for the item.",
          },
          detail: {
            type: "string",
            maxLength: 300,
            description: "Optional detail, such as room, dates, guests or what a partner quoted.",
          },
          estimatedCost: {
            type: "number",
            minimum: 0,
            maximum: 1000000,
            description: "Optional estimated cost in US dollars, from a tool result only.",
          },
        },
      },
      execute: SiteActions.addItem,
    };
  }

  static addItem(args) {
    return App.page.addItem({
      title: args.title,
      detail: args.detail,
      estimatedCost: args.estimatedCost,
    });
  }

  /**
   * Remove an itinerary item. Undoable by adding it again, so it runs without a dialog.
   *
   * :return: The action definition.
   */
  static removeItemAction() {
    return {
      name: "remove_from_itinerary",
      description: "Call it only when the visitor asks, with an item id from website_get_itinerary_state. Remove that item from the itinerary. Returns the updated itinerary, or ok false when the item is already gone.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["id"],
        properties: {
          id: {
            type: "string",
            maxLength: 40,
            description: "The item's id from website_get_itinerary_state.",
          },
        },
      },
      execute: SiteActions.removeItem,
    };
  }

  static removeItem(args) {
    return App.page.removeItem(args.id);
  }

  /**
   * Save the itinerary as a named proposal. Cannot be un-saved, so the browser asks
   * the visitor first.
   *
   * :return: The action definition.
   */
  static saveProposalAction() {
    return {
      name: "save_trip_proposal",
      description: "Call it only when the visitor asks to save the plan, and first call website_get_itinerary_state and wait for its result: the itinerary must not be empty. Save the itinerary as a named proposal with an id like TLP-MMDD-N. The proposal stays in this page only and books nothing: partner sites take their own reservations. Returns the proposal, or ok false with a reason.",
      effect: "irreversible",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: SiteActions.saveProposal,
    };
  }

  static saveProposal() {
    return App.page.saveProposal();
  }
}

export const registerActions = SiteActions.registerActions;
