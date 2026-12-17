/**
 * TL AgentConnect's national destination guide and partner directory.
 *
 * DEMO DATA: destinations, facts and partner details are fictional or simplified for
 * the TL AgentConnect demo. They are not live travel data, and nothing here confirms
 * availability or bookings.
 *
 * This file is the directory the concierge reads through website_get_destination_guide.
 * It is the extension point for the network: a new partner site joins by adding one
 * entry to PARTNERS (plus its URL in the network's HOCON) — no redesign, and a new
 * destination or service category is one row here.
 */
export class DestinationData {
  /**
   * The service categories a partner site can offer. The concierge matches requests
   * against these, so a partner in any category joins the same way.
   */
  static CATEGORIES = [
    "accommodation",
    "tours-and-guides",
    "transport",
    "food",
    "activities",
    "other",
  ];

  /**
   * One destination per municipality, west to east, then the Oecusse exclave and
   * Atauro island. "municipality" is the official region the partner directory
   * matches on; "days" is a suggested stay.
   */
  static DESTINATIONS = [
    {
      id: "dili",
      map: "-8.5586,125.5736",
      scene: "coast",
      name: "Dili",
      municipality: "Dili",
      region: "North coast, the capital",
      days: "1 to 2 days",
      blurb: "The capital and usual entry point: the Cristo Rei statue, Tais market, the waterfront and the flight and boat links to the rest of the country.",
      highlights: ["Cristo Rei", "Tais market", "Waterfront restaurants", "National museum"],
      partners: [],
    },
    {
      id: "liquica",
      map: "-8.5875,125.3419",
      scene: "coast",
      name: "Liquiça",
      municipality: "Liquiça",
      region: "West of Dili",
      days: "1 day",
      blurb: "Beaches and hill towns a short drive west of the capital, with old Portuguese-era buildings and quiet coastal villages.",
      highlights: ["Maubara fort", "West coast beaches", "Hill viewpoints"],
      partners: [],
    },
    {
      id: "ermera",
      map: "-8.7238,125.4357",
      scene: "mountain",
      name: "Ermera",
      municipality: "Ermera",
      region: "Western highlands",
      days: "1 to 2 days",
      blurb: "Coffee country in the highlands around Gleno: misty ridges, plantation roads and cooler air above the coast.",
      highlights: ["Coffee farms", "Gleno town", "Highland views"],
      partners: [],
    },
    {
      id: "aileu",
      map: "-8.7047,125.6089",
      scene: "mountain",
      name: "Aileu",
      municipality: "Aileu",
      region: "Mountains south of Dili",
      days: "1 day",
      blurb: "The closest highland escape from Dili: eucalyptus ridges, small markets and a straight road south into the hills.",
      highlights: ["Mountain ridges", "Local markets", "South road views"],
      partners: [],
    },
    {
      id: "bobonaro",
      map: "-8.9917,125.2197",
      scene: "mountain",
      name: "Bobonaro",
      municipality: "Bobonaro",
      region: "Indonesian border west",
      days: "1 to 2 days",
      blurb: "Border country around Maliana and Balibo: the famous flag house, hot springs and dry-country scenery toward the frontier.",
      highlights: ["Balibo flag house", "Marobo hot springs", "Border markets"],
      partners: [],
    },
    {
      id: "covalima",
      map: "-9.3119,125.2568",
      scene: "coast",
      name: "Covalima",
      municipality: "Covalima",
      region: "South-west coast",
      days: "1 to 2 days",
      blurb: "The south-western plains around Suai: beaches, rice fields and the long coastal road toward the border.",
      highlights: ["Suai Loro beach", "Rice plains", "Coastal road"],
      partners: [],
    },
    {
      id: "ainaro",
      map: "-8.8380,125.5970",
      scene: "mountain",
      name: "Maubisse",
      municipality: "Ainaro",
      region: "Central mountains",
      days: "1 day",
      blurb: "Cool mountain air above 1,400 m, coffee country and the road south through the hills to the south coast.",
      highlights: ["Mountain views", "Coffee farms", "Hill walks"],
      partners: [],
    },
    {
      id: "manufahi",
      map: "-9.0055,125.6462",
      scene: "mountain",
      name: "Same",
      municipality: "Manufahi",
      region: "Interior south",
      days: "1 to 2 days",
      blurb: "The interior market town below Mount Kablaki, gateway to the south-coast road and highland treks.",
      highlights: ["Mount Kablaki", "Same market", "South-coast road"],
      partners: [],
    },
    {
      id: "manatuto",
      map: "-8.5175,126.0153",
      scene: "coast",
      name: "Manatuto",
      municipality: "Manatuto",
      region: "North-central coast",
      days: "1 day",
      blurb: "A quiet coastal town between Dili and Baucau, with a riverside setting, salt pans and a long pier.",
      highlights: ["Town pier", "Salt pans", "Laclo river"],
      partners: [],
    },
    {
      id: "viqueque",
      map: "-8.8583,126.3633",
      scene: "coast",
      name: "Viqueque",
      municipality: "Viqueque",
      region: "South-east",
      days: "1 to 2 days",
      blurb: "Timor-Leste's largest municipality: wide rivers, southern beaches and some of the country's least-visited coastline.",
      highlights: ["Southern beaches", "River crossings", "Remote coastline"],
      partners: [],
    },
    {
      id: "baucau",
      map: "-8.4713,126.4584",
      scene: "cliffs",
      name: "Baucau",
      municipality: "Baucau",
      region: "East coast",
      days: "1 to 2 days",
      blurb: "The second city, with a Portuguese-era pousada, a spring-fed pool and caves along the coast road east.",
      highlights: ["Old town pousada", "Pousada pool", "Coastal caves"],
      partners: [],
    },
    {
      id: "lautem",
      map: "-8.3533,127.3186",
      scene: "island",
      name: "Lautem and Jaco Island",
      municipality: "Lautem",
      region: "Far east tip",
      days: "2 to 3 days",
      blurb: "The far east: Lospalos and Com on the coast road, then Jaco, a sacred uninhabited island of white sand reached by a short local boat trip. Overnight stays on Jaco are not allowed.",
      highlights: ["Jaco Island beach", "Com fishing village", "Nino Konis Santana park"],
      partners: [],
    },
    {
      id: "oecusse",
      map: "-9.2022,124.3195",
      scene: "coast",
      name: "Oecusse",
      municipality: "Oecusse",
      region: "Western exclave",
      days: "2 to 3 days",
      blurb: "The coastal exclave inside Indonesian West Timor, reached by ferry or flight from Dili: beaches, hills and a distinct border culture around Pante Macassar.",
      highlights: ["Pante Macassar waterfront", "Lifau monument", "Exclave beaches"],
      partners: [],
    },
    {
      id: "atauro",
      map: "-8.2363,125.5947",
      scene: "island",
      name: "Atauro Island",
      municipality: "Atauro",
      region: "25 km north of Dili",
      days: "2 to 3 days",
      blurb: "Timor-Leste's snorkelling island: coral gardens straight off the beach at Beloi, village walks and dolphin sunsets. The public boat from Dili runs on Saturdays; charters run other days.",
      highlights: ["Beloi reef snorkelling", "Vila Maumeta market", "Sunset dolphin watching", "Eco-lodge stays"],
      partners: ["atauro-guesthouse", "atauro-tours"],
    },
  ];

  /**
   * The partner agent sites in the network, each an independent website that joins by
   * listing its municipality and the service categories it offers. Their network URLs
   * are also in the network's HOCON, which is the source of truth the agents use.
   */
  static PARTNERS = [
    {
      id: "atauro-guesthouse",
      name: "Beloi Beach Guesthouse",
      municipality: "Atauro",
      categories: ["accommodation"],
      networkUrl: "http://localhost:8081/atauro_guesthouse",
      siteUrl: "http://localhost:8081/",
      blurb: "Four demo rooms above Beloi Bay with breakfast and scooter parking.",
      shares: "Room search, prices and house policies; a booking inquiry you confirm in its own window.",
    },
    {
      id: "atauro-tours",
      name: "Atauro Reef Tours",
      municipality: "Atauro",
      categories: ["tours-and-guides", "activities"],
      networkUrl: "http://[::1]:8083/atauro_tours",
      siteUrl: "http://[::1]:8083/",
      blurb: "Snorkel trips, a coast cruise, a sunset dolphin cruise and a village walk.",
      shares: "Trip search, prices and availability; a reservation inquiry you confirm in its own window.",
    },
  ];

  /**
   * Find an item by its id.
   *
   * :param list: DESTINATIONS or PARTNERS
   * :param id: the id to look for
   * :return: the matching item, or null
   */
  static findById(list, id) {
    for (const item of list) {
      if (item.id === id) return item;
    }
    return null;
  }
}
