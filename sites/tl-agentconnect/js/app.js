// Boots the page: renders the destinations, partners and itinerary controls.
// site.js boots the assistant separately, so the page works without it.
import { ItineraryPage } from "./itinerary-page.js";

export class App {
  static page = null;
}

App.page = new ItineraryPage(document);
App.page.start();
