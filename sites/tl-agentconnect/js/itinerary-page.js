/**
 * Connects index.html to the itinerary state. The page's forms and buttons call these
 * methods; the assistant calls the same operations through the website actions in
 * site-actions.js. They return plain JSON: a refusal is {ok: false, reason, field} and
 * changes nothing.
 *
 * The itinerary and the saved proposal live in this page only, like the demo sites'
 * reservations: nothing is booked, emailed or sent anywhere.
 */
import { DestinationData } from "./destination-data.js";

export class ItineraryPage {
  /** Page-only facts the assistant reads, by topic, with the element id that holds each. */
  static FACT_IDS = {
    demo: "demo-note",
    how: "how-note",
    partners: "partners-note",
    contact: "contact-line",
  };

  /**
   * Create the page controller.
   *
   * :param doc: the page's document
   */
  constructor(doc) {
    this.doc = doc;
    // The items the visitor is planning, each {id, title, detail, estimatedCost}.
    this.items = [];
    // Bumped on every change, so the assistant can tell a stale read.
    this.version = 1;
    this.nextId = 1;
    // The saved proposal, or null: {id, savedAt, items, totalEstimate}.
    this.savedProposal = null;
  }

  /**
   * Render the destinations and partner cards, then connect the itinerary form.
   */
  start() {
    for (const destination of DestinationData.DESTINATIONS) {
      this.byId("destination-list").append(this.destinationCard(destination));
    }
    for (const partner of DestinationData.PARTNERS) {
      this.byId("partner-list").append(this.partnerCard(partner));
    }
    // The hero trip bar offers every destination in the guide.
    const select = this.byId("plan-destination");
    for (const destination of DestinationData.DESTINATIONS) {
      const option = this.element("option", destination.name);
      option.value = destination.name;
      select.append(option);
    }
    this.buildMapList();
    this.buildMapTabs();
    this.showOnMap(DestinationData.DESTINATIONS[0]);
    this.buildServiceFilters();
    this.byId("itinerary-form").addEventListener("submit", this.addFromForm.bind(this));
    this.byId("save-proposal").addEventListener("click", this.saveFromPage.bind(this));
    this.byId("plan-form").addEventListener("submit", this.planTrip.bind(this));
    this.renderItinerary();
  }

  /**
   * The hero trip bar: turn the four selects into a chat request, put it in the
   * assistant's input, send it and scroll to the chat.
   */
  planTrip(event) {
    event.preventDefault();
    const destination = this.byId("plan-destination").value;
    const kind = this.byId("plan-type").value;
    const days = this.byId("plan-days").value;
    const budget = this.byId("plan-budget").value;
    const parts = [`I want to visit ${destination}`];
    if (days !== "Any duration") parts.push(`for ${days}`);
    const wants = kind === "Any type" ? "places to stay and things to do" : kind.toLowerCase();
    const budgetText = budget === "Any budget" ? "" : ` under ${budget}`;
    const message = `${parts.join(" ")}. Find ${wants}${budgetText}.`;
    const input = this.doc.getElementById("ns-input");
    const send = this.doc.getElementById("ns-send");
    if (input && send) {
      input.value = message;
      send.click();
    }
    this.byId("assistant").scrollIntoView?.({behavior: "smooth", block: "start"});
  }

  /**
   * Build the clickable destination list next to the map.
   */
  buildMapList() {
    const list = this.byId("map-list");
    this.mapButtons = [];
    for (const destination of DestinationData.DESTINATIONS) {
      const button = this.element("button", "", "map-item");
      button.type = "button";
      button.setAttribute("role", "option");
      button.dataset.destId = destination.id;
      button.append(
        this.element("span", destination.name, "map-item-name"),
        this.element("span", destination.municipality, "map-item-sub"),
      );
      button.addEventListener("click", () => this.showOnMap(destination));
      list.append(button);
      this.mapButtons.push(button);
    }
  }

  /**
   * Wire the service filter tabs: show only the cards matching a category.
   */
  buildServiceFilters() {
    const tabs = this.byId("service-filters").children;
    const cards = this.byId("service-grid").children;
    for (const tab of tabs) {
      tab.addEventListener("click", () => {
        const cat = tab.dataset.cat;
        for (const t of tabs) {
          t.setAttribute("class", t === tab ? "filter-tab active" : "filter-tab");
        }
        for (const card of cards) {
          card.hidden = cat !== "all" && card.dataset.cat !== cat;
        }
      });
    }
  }

  /**
   * What each map layer asks Google Maps to show for the chosen destination.
   */
  static MAP_LAYERS = {
    overview: (d) => `${d.map}`,
    sights: (d) => `tourist attractions in ${d.name}, ${d.municipality}, Timor-Leste`,
    stay: (d) => `guesthouses and hotels in ${d.name}, ${d.municipality}, Timor-Leste`,
    food: (d) => `restaurants and cafes in ${d.name}, ${d.municipality}, Timor-Leste`,
  };

  /**
   * Connect the layer tabs above the map.
   */
  buildMapTabs() {
    this.mapLayer = "overview";
    this.mapTabs = [];
    for (const tab of this.byId("map-tabs").children) {
      tab.addEventListener("click", () => this.setMapLayer(tab.dataset.layer));
      this.mapTabs.push(tab);
    }
  }

  /**
   * Switch what the map shows (overview, sights, stays, food) for the destination.
   */
  setMapLayer(layer) {
    this.mapLayer = layer;
    for (const tab of this.mapTabs) {
      const active = tab.dataset.layer === layer;
      tab.setAttribute("class", active ? "map-tab active" : "map-tab");
      tab.setAttribute("aria-selected", active ? "true" : "false");
    }
    if (this.mapDestination) this.refreshMap();
  }

  /**
   * Point the map at a destination and mark it in the list.
   */
  showOnMap(destination) {
    this.mapDestination = destination;
    this.refreshMap();
    for (const button of this.mapButtons || []) {
      const active = button.dataset.destId === destination.id;
      button.setAttribute("class", active ? "map-item active" : "map-item");
      button.setAttribute("aria-selected", active ? "true" : "false");
    }
    // Explain the municipality under the map: region, stay and highlights.
    const info = this.byId("map-info");
    info.textContent = "";
    const title = this.element("p", `${destination.name} — ${destination.region}`, "map-info-title");
    const days = this.element("span", `suggested ${destination.days}`, "chip chip-region");
    const blurb = this.element("p", destination.blurb, "map-info-blurb");
    const chips = this.element("div", "", "chips");
    for (const item of destination.highlights) {
      chips.append(this.element("span", item, "chip"));
    }
    info.append(title, days, blurb, chips);
  }

  /**
   * Reload the map for the current destination and layer.
   */
  refreshMap() {
    const d = this.mapDestination;
    const query = encodeURIComponent(ItineraryPage.MAP_LAYERS[this.mapLayer](d));
    const zoom = this.mapLayer === "overview" ? 11 : 12;
    this.byId("map-frame").src = `https://www.google.com/maps?q=${query}&z=${zoom}&hl=en&output=embed`;
  }

  /**
   * Render a destination card.
   */
  destinationCard(destination) {
    const highlights = this.element("ul", "", "amenities");
    for (const item of destination.highlights) {
      highlights.append(this.element("li", item));
    }
    const scene = destination.scene || "coast";
    const photo = this.element("div", "", `dest-photo scene-${scene}`);
    const badge = this.element("span", "", `card-ic ic-${scene}`);
    badge.setAttribute("aria-hidden", "true");
    photo.append(
      badge,
      this.element("span", `suggested ${destination.days}`, "dest-days"),
      this.element("h3", destination.name),
    );
    const chips = this.element("div", "", "chips");
    chips.append(this.element("span", destination.municipality, "chip chip-region"));
    const body = this.element("div", "", "dest-body");
    body.append(
      chips,
      this.element("p", destination.region, "facts"),
      this.element("p", destination.blurb),
      highlights,
    );
    const card = this.element("article", "", "destination");
    card.append(photo, body);
    return card;
  }

  /**
   * Render a partner card with a link to the partner's own site.
   */
  partnerCard(partner) {
    const chips = this.element("div", "", "chips");
    chips.append(this.element("span", partner.municipality, "chip chip-region"));
    for (const category of partner.categories) {
      chips.append(this.element("span", category, `chip chip-cat cat-${category}`));
    }
    const card = this.element("article", "", `partner cat-${partner.categories[0]}`);
    card.append(
      this.element("h3", partner.name),
      chips,
      this.element("p", "Demo partner site", "facts"),
      this.element("p", partner.blurb),
      this.element("p", `Shares with your chat here: ${partner.shares}`, "note"),
    );
    const link = this.element("a", `Open ${partner.name}`, "partner-link");
    link.href = partner.siteUrl;
    card.append(link);
    return card;
  }

  /**
   * Read the guide data, today's date, the itinerary and the page's facts for the
   * assistant.
   *
   * :return: the state as plain JSON
   */
  readState() {
    return Object.assign(ItineraryPage.siteState(), {
      itinerary: this.itineraryState(),
      savedProposal: this.savedProposal,
      pageFacts: this.pageFacts(),
    });
  }

  /**
   * Read the state that needs no page: today, the destinations, the partners and the
   * demo note. The action bridge shares it with other sites (bridge/bridge-actions.js).
   *
   * :return: that state as plain JSON
   */
  static siteState() {
    return {
      today: ItineraryPage.todayFacts(),
      serviceCategories: DestinationData.CATEGORIES,
      destinations: DestinationData.DESTINATIONS.map((item) => ({
        id: item.id,
        name: item.name,
        municipality: item.municipality,
        region: item.region,
        suggestedDays: item.days,
        blurb: item.blurb,
        highlights: item.highlights,
        partnerAgents: item.partners.map((id) => DestinationData.findById(DestinationData.PARTNERS, id).name),
      })),
      partners: DestinationData.PARTNERS.map((partner) => ({
        name: partner.name,
        municipality: partner.municipality,
        categories: partner.categories,
        blurb: partner.blurb,
        shares: partner.shares,
        siteUrl: partner.siteUrl,
      })),
      demoNote: "All destinations, prices and partner data are fictional demo data. Partner agents share demo availability only; no real bookings exist.",
    };
  }

  /**
   * Read the itinerary alone, for the itinerary specialist.
   *
   * :return: the items, their count and the list version
   */
  itineraryState() {
    return {
      items: this.items.map((item) => Object.assign({}, item)),
      count: this.items.length,
      version: this.version,
      totalEstimate: this.totalEstimate(),
    };
  }

  /**
   * The facts the page's own HTML holds: the demo note, how linking works, the partner
   * note and contact.
   */
  pageFacts() {
    return ItineraryPage.factsIn(this.doc);
  }

  /**
   * Read the page's facts from a document of the page: the page itself, or the copy the
   * action bridge fetches (bridge/bridge-actions.js).
   *
   * :param doc: the page's document
   * :return: the facts by topic, each with its text and links
   */
  static factsIn(doc) {
    const facts = {};
    for (const [topic, id] of Object.entries(ItineraryPage.FACT_IDS)) {
      const node = doc.getElementById(id);
      const links = [];
      for (const anchor of node ? node.querySelectorAll("a") : []) {
        links.push({text: anchor.textContent.trim(), href: anchor.href});
      }
      facts[topic] = {
        text: node ? node.textContent.trim().replace(/\s+/g, " ") : "",
        links: links,
      };
    }
    return facts;
  }

  /**
   * Today's date in ISO and readable form.
   */
  static todayFacts() {
    const iso = new Date().toISOString().slice(0, 10);
    return {
      date: iso,
      day: new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-US", {weekday: "short", month: "short", day: "numeric", year: "numeric", timeZone: "UTC"}),
    };
  }

  /**
   * The form's add button. Keeps the form's values on a refusal so nothing typed is lost.
   */
  addFromForm(event) {
    event.preventDefault();
    const result = this.addItem({
      title: this.value("item-title"),
      detail: this.value("item-detail"),
      estimatedCost: this.value("item-cost"),
    });
    if (!result.ok) {
      this.announce(`Please check the itinerary. ${result.reason}`);
      return;
    }
    for (const id of ["item-title", "item-detail", "item-cost"]) this.byId(id).value = "";
  }

  /**
   * The page's save button.
   */
  saveFromPage() {
    const result = this.saveProposal();
    if (!result.ok) {
      this.announce(result.reason);
    }
  }

  /**
   * Add an item to the itinerary. The visitor can remove it again, so this is an
   * undoable write.
   *
   * :param item: {title, detail, estimatedCost}; estimatedCost is a number of dollars, or null
   * :return: the updated itinerary state, or a refusal
   */
  addItem(item) {
    const cleaned = ItineraryPage.cleanItem(item);
    const errors = ItineraryPage.checkItem(cleaned);
    if (!errors.title && this.items.some((existing) => existing.title.toLowerCase() === cleaned.title.toLowerCase())) {
      errors.title = "That item is already on your itinerary.";
    }
    if (Object.keys(errors).length > 0) return ItineraryPage.refusal(errors);
    this.items.push({
      id: `item-${this.nextId++}`,
      title: cleaned.title,
      detail: cleaned.detail,
      estimatedCost: cleaned.estimatedCost,
    });
    this.version += 1;
    this.renderItinerary();
    this.announce(`Added "${cleaned.title}" to your itinerary.`);
    return {
      ok: true,
      itinerary: this.itineraryState(),
    };
  }

  /**
   * Remove an item by its id.
   *
   * :param id: the item's id
   * :return: the updated itinerary state, or a refusal
   */
  removeItem(id) {
    const index = this.items.findIndex((item) => item.id === id);
    if (index < 0) {
      return ItineraryPage.refusal({id: "That item is no longer on your itinerary. Read the itinerary again."});
    }
    const [removed] = this.items.splice(index, 1);
    this.version += 1;
    this.renderItinerary();
    this.announce(`Removed "${removed.title}" from your itinerary.`);
    return {
      ok: true,
      itinerary: this.itineraryState(),
    };
  }

  /**
   * Check a save without saving: what the dialog and the assistant show. A proposal
   * needs at least one item.
   *
   * :return: the items, count and estimate, or a refusal
   */
  checkProposal() {
    if (this.items.length === 0) {
      return ItineraryPage.refusal({items: "Your itinerary is empty. Add at least one item first."});
    }
    return {
      ok: true,
      items: this.items.map((item) => item.title).join("; "),
      count: this.items.length,
      totalEstimate: this.totalEstimate(),
    };
  }

  /**
   * Save the itinerary as a named proposal. Irreversible: it makes a record the visitor
   * cannot un-save, though it books nothing.
   *
   * :return: the saved proposal, or a refusal
   */
  saveProposal() {
    const check = this.checkProposal();
    if (!check.ok) return check;
    const proposal = {
      id: this.newProposalId(),
      savedAt: ItineraryPage.todayFacts().date,
      items: this.items.map((item) => Object.assign({}, item)),
      totalEstimate: this.totalEstimate(),
      note: "Saved in this page only. This is not a booking: partner sites take their own reservations.",
    };
    this.savedProposal = proposal;
    this.version += 1;
    this.renderItinerary();
    this.announce(`Proposal ${proposal.id} saved. Nothing was booked.`);
    return {
      ok: true,
      proposal: proposal,
    };
  }

  /**
   * A proposal id that reads as a label, not a booking code.
   */
  newProposalId() {
    return `TLP-${ItineraryPage.todayFacts().date.replace(/-/g, "").slice(4)}-${this.nextId}`;
  }

  /**
   * The itinerary's estimated cost, when every item has one.
   */
  totalEstimate() {
    let total = 0;
    for (const item of this.items) {
      if (typeof item.estimatedCost !== "number") return null;
      total += item.estimatedCost;
    }
    return this.items.length ? Math.round(total * 100) / 100 : 0;
  }

  /**
   * Redraw the itinerary list and its buttons.
   */
  renderItinerary() {
    const list = this.byId("itinerary-list");
    list.replaceChildren();
    if (this.items.length === 0) {
      list.append(this.element("li", "Nothing here yet. Ask the assistant to plan a trip, or add an item below.", "empty"));
    }
    for (const item of this.items) {
      const row = this.element("li", "", "itinerary-item");
      const cost = typeof item.estimatedCost === "number" ? ` · about $${item.estimatedCost.toFixed(2)}` : "";
      row.append(this.element("span", `${item.title}${cost}`, "item-title"));
      if (item.detail) {
        row.append(this.element("span", item.detail, "note"));
      }
      const remove = this.element("button", "Remove");
      remove.type = "button";
      remove.addEventListener("click", () => this.removeItem(item.id));
      row.append(remove);
      list.append(row);
    }
    const estimate = this.totalEstimate();
    this.byId("itinerary-total").textContent = estimate === null ? "" : `Estimated total: $${estimate.toFixed(2)}`;
    const saved = this.byId("saved-proposal");
    saved.replaceChildren();
    if (this.savedProposal) {
      saved.append(
        this.element("p", `Saved proposal ${this.savedProposal.id} (${this.savedProposal.items.length} items, saved ${this.savedProposal.savedAt}). Not a booking.`),
      );
    }
  }

  /**
   * Clean an item's fields.
   *
   * :param item: the item as given
   * :return: the cleaned item
   */
  static cleanItem(item) {
    const given = item || {};
    return {
      title: ItineraryPage.text(given.title),
      detail: ItineraryPage.text(given.detail),
      estimatedCost: ItineraryPage.cost(given.estimatedCost),
    };
  }

  /**
   * Check a cleaned item.
   *
   * :param item: the cleaned item
   * :return: errors by field name
   */
  static checkItem(item) {
    const errors = {};
    if (!item.title) {
      errors.title = "Give the item a short title.";
    } else if (item.title.length > 80) {
      errors.title = "Keep the title to 80 characters.";
    }
    if (item.detail.length > 300) {
      errors.detail = "Keep the detail to 300 characters.";
    }
    if (item.estimatedCost === "invalid") {
      errors.estimatedCost = "Give the estimated cost as a number of dollars, or leave it out.";
    }
    return errors;
  }

  /**
   * Turn a cost value into a number of dollars, "invalid", or null.
   */
  static cost(value) {
    if (value === undefined || value === null || value === "") return null;
    const number = typeof value === "number" ? value : Number(String(value).replace(/[$,\s]/g, ""));
    if (!Number.isFinite(number) || number < 0 || number > 1000000) return "invalid";
    return Math.round(number * 100) / 100;
  }

  /**
   * Turn a value into trimmed text.
   */
  static text(value) {
    if (typeof value === "number") return String(value);
    return typeof value === "string" ? value.trim() : "";
  }

  /**
   * Turn errors into a refusal.
   */
  static refusal(errors) {
    return {
      ok: false,
      reason: Object.values(errors).join(" "),
      field: Object.keys(errors)[0],
      errors: Object.assign({}, errors),
    };
  }

  element(tag, text, className) {
    const node = this.doc.createElement(tag);
    if (text) node.textContent = text;
    if (className) node.className = className;
    return node;
  }

  byId(id) {
    return this.doc.getElementById(id);
  }

  value(id) {
    return this.byId(id).value.trim();
  }

  announce(message) {
    this.byId("status").textContent = message;
  }
}
