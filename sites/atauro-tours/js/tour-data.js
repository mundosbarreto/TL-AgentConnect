/**
 * The tour company's trips, booking limits, conservation fee and existing
 * reservations.
 *
 * DEMO DATA: trips, prices and reservations are fictional for the TL AgentConnect
 * demo. Prices are whole US cents. policies.html repeats the conservation fee, the
 * booking limits, the Sunset Dolphin Cruise's age limit, and which trips take dogs
 * and wheelchairs, so change both together.
 */
export class TourData {
  /**
   * The tours. days holds getUTCDay() numbers (0 is Sunday), listed from
   * Monday, because the page describes them in that order. times are "HH:MM".
   * places is how many adults and children one departure takes.
   */
  static TOURS = [
    {
      id: "reef-snorkel",
      name: "Reef Snorkel Trip",
      kind: "boat",
      vessel: "Nalekun",
      minutes: 90,
      days: [1, 2, 3, 4, 5, 6, 0],
      times: ["10:00", "14:00"],
      places: 12,
      adultPrice: 3800,
      childPrice: 2200,
      minAge: 0,
      dogsWelcome: false,
      highlights: ["Coral gardens straight off the boat", "Reef fish, turtles and the odd reef shark", "Mask, snorkel and fins included"],
      access: "Board down two steps from the boat at Beloi pier. The crew can help, but wheelchairs can't board.",
    },
    {
      id: "coast-cruise",
      name: "Atauro Coast Cruise",
      kind: "boat",
      vessel: "Lorosa'e",
      minutes: 60,
      days: [1, 2, 3, 4, 5, 6, 0],
      times: ["11:30", "15:00"],
      places: 20,
      adultPrice: 2400,
      childPrice: 1400,
      minAge: 0,
      dogsWelcome: true,
      highlights: ["The Atauro coastline and Beloi village from the water", "Fishing boats and the morning market on the pier", "Covered seating"],
      access: "Step-free boarding by ramp, with space for one wheelchair and an accessible toilet.",
    },
    {
      id: "sunset-cruise",
      name: "Sunset Dolphin Cruise",
      kind: "boat",
      vessel: "Kuda Laut",
      minutes: 120,
      days: [5, 6],
      times: ["16:00"],
      places: 8,
      adultPrice: 5500,
      childPrice: 4000,
      minAge: 12,
      dogsWelcome: false,
      highlights: ["Dolphins most evenings", "The Wetar strait at dusk", "Blankets and ginger tea"],
      access: "Climb over the side from the pontoon, with a hand from the crew. Wheelchairs can't board.",
    },
    {
      id: "village-walk",
      name: "Beloi Village Walk",
      kind: "walk",
      vessel: null,
      minutes: 75,
      days: [3, 6, 0],
      times: ["10:30"],
      places: 16,
      adultPrice: 1500,
      childPrice: 500,
      minAge: 0,
      dogsWelcome: true,
      highlights: ["Stories of Beloi village and the island's weavers", "The Sunday market when it runs", "A local guide all the way"],
      access: "Level and step-free along the village lanes, with one 300 m unpaved stretch.",
    },
  ];

  /** The Atauro conservation fee, per passenger aged 4 and over, on boat trips only. */
  static CONSERVATION_FEE = 150;

  /** The most places one reservation can take on one departure. */
  static MAX_PLACES = 8;

  /** The most trips in the basket and in one reservation. */
  static MAX_TRIPS = 4;

  /** The furthest date visitors can book, in days from today. The nearest is tomorrow. */
  static BOOK_AHEAD_DAYS = 60;

  /**
   * Reservations other visitors have made. Each trip runs on the first date,
   * at least fromToday days from today, on which its tour runs. So the
   * reservations move with the date and always land on a running day.
   */
  static EXISTING_RESERVATIONS = [
    {
      code: "AT-3MVK",
      firstName: "Elsie",
      lastName: "Thorne",
      trips: [
        {
          tourId: "reef-snorkel",
          fromToday: 1,
          time: "10:00",
          adults: 2,
          children: 2,
          under4s: 0,
        },
      ],
    },
    {
      code: "AT-8RPD",
      firstName: "Hugo",
      lastName: "Brandt",
      trips: [
        {
          tourId: "reef-snorkel",
          fromToday: 1,
          time: "10:00",
          adults: 6,
          children: 2,
          under4s: 1,
        },
      ],
    },
    {
      code: "AT-W7NB",
      firstName: "Colm",
      lastName: "Doyle",
      trips: [
        {
          tourId: "reef-snorkel",
          fromToday: 1,
          time: "14:00",
          adults: 2,
          children: 2,
          under4s: 1,
        },
      ],
    },
    {
      code: "AT-5JXT",
      firstName: "Ines",
      lastName: "Moreau",
      trips: [
        {
          tourId: "reef-snorkel",
          fromToday: 1,
          time: "14:00",
          adults: 6,
          children: 0,
          under4s: 0,
        },
      ],
    },
    {
      code: "AT-K2HC",
      firstName: "Rami",
      lastName: "Osei",
      trips: [
        {
          tourId: "coast-cruise",
          fromToday: 0,
          time: "15:00",
          adults: 2,
          children: 0,
          under4s: 0,
        },
      ],
    },
    {
      code: "AT-T6FY",
      firstName: "Tess",
      lastName: "Lindqvist",
      trips: [
        {
          tourId: "sunset-cruise",
          fromToday: 1,
          time: "16:00",
          adults: 2,
          children: 0,
          under4s: 0,
        },
        {
          tourId: "village-walk",
          fromToday: 1,
          time: "10:30",
          adults: 2,
          children: 0,
          under4s: 0,
        },
      ],
    },
    {
      code: "AT-B9QS",
      firstName: "Ezra",
      lastName: "Kahale",
      trips: [
        {
          tourId: "sunset-cruise",
          fromToday: 1,
          time: "16:00",
          adults: 4,
          children: 0,
          under4s: 0,
        },
      ],
    },
    {
      code: "AT-D3GU",
      firstName: "Maud",
      lastName: "Pryce",
      trips: [
        {
          tourId: "village-walk",
          fromToday: 1,
          time: "10:30",
          adults: 2,
          children: 2,
          under4s: 0,
        },
      ],
    },
  ];

  /**
   * Find a tour by its id.
   *
   * :param list: TOURS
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
