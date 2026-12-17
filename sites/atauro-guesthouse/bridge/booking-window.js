// The booking inquiry this site shares with TL AgentConnect, through its action bridge.
// bridge-actions.js registers it.
//
// A booking is a write, so the runtime runs it in a window on this site that the visitor
// sees. This module shows the priced stay and a details form there, with the site's own
// stylesheet. The visitor types their name, email, phone, arrival time and requests here;
// the calling assistant gets back only the stay. The confirmation code goes back as
// private context (sly_data): the visitor's chat shows it to them, and no model sees it.
import { BookingFacts } from "../js/booking-facts.js";
import { BookingPage } from "../js/booking-page.js";
import { GuesthouseData } from "../js/guesthouse-data.js";
import { PriceCalculator } from "../js/price-calculator.js";
import { ReservationBook } from "../js/reservation-book.js";
import { StayRules } from "../js/stay-rules.js";
import { SavedStays } from "./saved-stays.js";

/**
 * Shares one booking inquiry for one room, dates, guests and extras, in one call.
 *
 * The window starts a fresh reservation book, like a fresh booking page, plus the bridge
 * bookings saved earlier, so the same room cannot be booked twice through the bridge.
 * A real site would send the booking to its own server here.
 */
export class BookingWindow {
  /**
   * The sites allowed to make this write, as exact origins with the port. Never "*".
   * Add the deployed TL AgentConnect origin here before hosting.
   */
  static CALLERS = [
    "http://127.0.0.1:8080",
  ];

  /** The visitor's own details, which the agents never see. */
  static FIELDS = [
    {
      name: "firstName",
      label: "First name",
      type: "text",
      autocomplete: "given-name",
      maxLength: 60,
      row: "name",
    },
    {
      name: "lastName",
      label: "Last name",
      type: "text",
      autocomplete: "family-name",
      maxLength: 60,
      row: "name",
    },
    {
      name: "email",
      label: "Email",
      type: "email",
      autocomplete: "email",
      maxLength: 120,
      row: "contact",
    },
    {
      name: "phone",
      label: "Phone (optional)",
      type: "tel",
      autocomplete: "tel",
      maxLength: 20,
      row: "contact",
    },
  ];

  static SITE_NAME = "Beloi Beach Guesthouse";

  /**
   * Layout for this small window, on top of the site's stylesheet.
   */
  static STYLE = `
.booking-window header { flex-direction: row; align-items: center; padding: 12px 18px; }
.booking-window main { max-width: 620px; padding-top: 4px; }
.booking-window .intro { padding: 4px 0 0; }
.booking-window h1 { font-size: 1.8rem; margin: 2px 0 6px; }
.booking-window .panel { margin-top: 16px; padding: 16px 18px; }
.booking-window .summary { margin: 8px 0; }
.booking-window label { margin-top: 10px; }
.booking-window .panel h2, .booking-window .confirmation h2 { font-size: 1.4rem; margin: 0 0 2px; }
.booking-window .price { margin-top: 14px; width: 100%; }
.booking-window .price td:last-child { text-align: right; white-space: nowrap; }
.booking-window .price td:nth-child(2) { color: #55625f; }
.booking-window .price tr.total td { font-weight: 700; border-bottom: 0; padding-top: 10px; }
.booking-window fieldset { margin: 0; }
.booking-window legend { margin-bottom: 2px; }
.booking-window .actions { display: flex; flex-wrap: wrap; gap: 12px; margin-top: 12px; }
.booking-window .actions button { margin-top: 0; }
.booking-window .code { font-family: Georgia, serif; font-size: 2rem; font-weight: 700; letter-spacing: .04em; margin: 0 0 8px; }
.booking-window .field-error[hidden] { display: none; }
.booking-window textarea { width: 100%; }
`;

  /**
   * Describe the shared booking inquiry.
   *
   * :return: The action definition.
   */
  static definition() {
    return {
      name: "request_booking",
      description: "Request one room booking in one call. Call quote_stay first and use its roomId, dates, guests and extras. A window opens on this site, where the visitor checks the stay and types their own name, email, phone, arrival time and requests, so never ask for them. It returns only once the visitor has confirmed or cancelled there: with ok true, the booking request is made and the window has closed. Returns the stay, the total and cancelling terms, or ok false with the site's reason, such as the visitor cancelling. The confirmation code is not in the result: the visitor's chat shows it privately, so never ask for it or make one up. Takes no payment: the visitor pays at the guesthouse.",
      effect: "irreversible",
      availability: "bridge",
      callerOrigins: BookingWindow.CALLERS,
      confirmsInWindow: true,
      slyData: {
        writes: ["stay_code"],
      },
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["roomId", "checkIn", "checkOut", "guests"],
        properties: {
          roomId: {
            type: "string",
            enum: BookingWindow.roomIds(),
            description: "Room id from quote_stay.",
          },
          checkIn: {
            type: "string",
            format: "date",
            description: "Check-in date as YYYY-MM-DD.",
          },
          checkOut: {
            type: "string",
            format: "date",
            description: "Check-out date as YYYY-MM-DD.",
          },
          guests: {
            type: "integer",
            minimum: 1,
            maximum: 20,
            description: "Number of guests.",
          },
          extras: {
            type: "array",
            maxItems: 10,
            items: {
              type: "string",
              enum: BookingWindow.extraIds(),
            },
            description: "Extra ids from quote_stay, each once. Leave out for none.",
          },
        },
      },
      execute: BookingWindow.book,
    };
  }

  static roomIds() {
    return GuesthouseData.ROOMS.map((room) => room.id);
  }

  static extraIds() {
    return GuesthouseData.EXTRAS.map((extra) => extra.id);
  }

  /**
   * Check the stay with the site's rules, then ask the visitor in this window.
   *
   * :param args: The validated stay.
   * :param context: The bridge's call details, with the calling site's origin.
   * :return: A refusal now, or a promise of the booking or the visitor's cancel.
   */
  static book(args, context) {
    const book = new ReservationBook();
    SavedStays.addTo(book);
    const stay = BookingPage.stayOf(args);
    const priced = book.quote(stay);
    if (priced.errors) {
      return BookingPage.refusal(priced.errors);
    }
    const state = {
      book,
      stay,
      quote: priced.quote,
      caller: BookingWindow.hostOf(context?.callerOrigin),
      done: false,
    };
    return new Promise(BookingWindow.showForm.bind(null, state));
  }

  /**
   * Show the priced stay and the details form, and wait for the visitor.
   */
  static showForm(state, resolve) {
    state.resolve = resolve;
    document.title = `Book with ${BookingWindow.SITE_NAME}`;
    BookingWindow.addStyles();
    document.body.classList.add("booking-window");
    const box = BookingWindow.element("main", "");
    box.append(
      BookingWindow.intro(state),
      BookingWindow.stayCard(state),
      BookingWindow.form(state, box),
    );
    document.body.append(BookingWindow.header(), box);
    state.form.elements.firstName.focus();
  }

  static addStyles() {
    const sheet = document.createElement("link");
    sheet.rel = "stylesheet";
    sheet.href = new URL("../styles.css", import.meta.url).href;
    const icon = document.createElement("link");
    icon.rel = "icon";
    icon.type = "image/svg+xml";
    icon.href = new URL("../favicon.svg", import.meta.url).href;
    document.head.append(sheet, icon, BookingWindow.element("style", BookingWindow.STYLE));
  }

  static header() {
    const header = document.createElement("header");
    const brand = BookingWindow.element("span", "Beloi Beach ", "brand");
    brand.append(BookingWindow.element("span", "Guesthouse"));
    header.append(brand, BookingWindow.element("span", "Booking window", "note"));
    return header;
  }

  static intro(state) {
    const intro = BookingWindow.element("section", "", "intro");
    intro.append(
      BookingWindow.element("p", "Booking request from another site's chat", "eyebrow"),
      BookingWindow.element("h1", "Confirm your stay"),
      BookingWindow.element(
        "p",
        `The assistant on ${state.caller} asked us to request this fictional demo booking for you. Type your details here, not in the chat. Its chat gets only the stay; the confirmation code is shown to you privately.`,
        "note",
      ),
    );
    return intro;
  }

  static stayCard(state) {
    const room = GuesthouseData.findById(GuesthouseData.ROOMS, state.stay.roomId);
    const card = BookingWindow.element("section", "", "panel");
    card.setAttribute("aria-label", "Your stay");
    card.append(
      BookingWindow.element("h2", room.name),
      BookingWindow.element("p", `${room.beds} · sleeps ${room.maxGuests}`, "note"),
      BookingWindow.summary([
        ["Dates", BookingFacts.dates(state.stay, state.quote.nights)],
        ["Guests", String(state.stay.guests)],
        ["Extras", BookingFacts.extraNames(state.stay.extras).join(", ") || "None"],
      ]),
      BookingWindow.priceTable(state.quote),
    );
    const terms = ReservationBook.cancellationTerms({
      status: "confirmed",
      stay: state.stay,
      guest: {},
      quote: state.quote,
    });
    let note = "Nothing to pay now. You pay at the guesthouse when you arrive.";
    if (terms) {
      note += ` If you cancel today: ${terms.fee > 0 ? PriceCalculator.money(terms.fee) : "no charge"} (${terms.rule}).`;
    }
    card.append(BookingWindow.element("p", note, "note"));
    return card;
  }

  static priceTable(quote) {
    const table = BookingWindow.element("table", "", "price");
    const body = document.createElement("tbody");
    for (const line of quote.lines) {
      body.append(BookingWindow.row([line.label, line.detail, PriceCalculator.money(line.amount)], ""));
    }
    body.append(BookingWindow.row(["Total", "Pay at the guesthouse", PriceCalculator.money(quote.total)], "total"));
    table.append(body);
    return table;
  }

  static row(cells, className) {
    const row = BookingWindow.element("tr", "", className);
    for (const text of cells) {
      row.append(BookingWindow.element("td", text));
    }
    return row;
  }

  static summary(pairs) {
    const list = BookingWindow.element("dl", "", "summary");
    for (const [term, value] of pairs) {
      list.append(BookingWindow.element("dt", term), BookingWindow.element("dd", value));
    }
    return list;
  }

  static form(state, box) {
    const form = BookingWindow.element("form", "", "panel");
    form.noValidate = true;
    state.form = form;
    state.messages = {};
    state.messages.request = BookingWindow.message("request");
    state.messages.request.setAttribute("role", "alert");
    const fieldset = document.createElement("fieldset");
    fieldset.append(BookingWindow.element("legend", "Your details"));
    const rows = {};
    for (const field of BookingWindow.FIELDS) {
      if (!rows[field.row]) {
        rows[field.row] = BookingWindow.element("div", "", "field-row");
        fieldset.append(rows[field.row]);
      }
      rows[field.row].append(BookingWindow.field(state, field));
    }
    fieldset.append(BookingWindow.arrivalField(state), BookingWindow.requestsField(state));
    const confirmButton = BookingWindow.element("button", "Request this booking");
    confirmButton.type = "submit";
    const cancelButton = BookingWindow.element("button", "Cancel", "secondary");
    cancelButton.type = "button";
    const actions = BookingWindow.element("div", "", "actions");
    actions.append(confirmButton, cancelButton);
    form.append(state.messages.request, fieldset, actions);
    form.addEventListener("submit", BookingWindow.submit.bind(null, state, box));
    cancelButton.addEventListener("click", BookingWindow.cancel.bind(null, state, box));
    return form;
  }

  static field(state, field) {
    const id = `book-${field.name}`;
    const wrap = BookingWindow.element("div", "", "field");
    const label = BookingWindow.element("label", field.label);
    label.htmlFor = id;
    const input = document.createElement("input");
    input.id = id;
    input.name = field.name;
    input.type = field.type;
    input.autocomplete = field.autocomplete;
    input.maxLength = field.maxLength;
    if (field.name !== "phone") input.required = true;
    state.messages[field.name] = BookingWindow.message(field.name);
    input.setAttribute("aria-describedby", state.messages[field.name].id);
    wrap.append(label, input, state.messages[field.name]);
    return wrap;
  }

  static arrivalField(state) {
    const wrap = BookingWindow.element("div", "", "field");
    const label = BookingWindow.element("label", "Estimated arrival");
    label.htmlFor = "book-arrival";
    const select = document.createElement("select");
    select.id = "book-arrival";
    select.name = "arrival";
    select.required = true;
    select.append(new Option("Choose a time", ""));
    for (const time of GuesthouseData.ARRIVAL_TIMES) {
      select.append(new Option(time, time));
    }
    state.messages.arrival = BookingWindow.message("arrival");
    select.setAttribute("aria-describedby", state.messages.arrival.id);
    wrap.append(label, select, state.messages.arrival);
    return wrap;
  }

  static requestsField(state) {
    const wrap = BookingWindow.element("div", "", "field");
    const label = BookingWindow.element("label", "Special requests (optional)");
    label.htmlFor = "book-requests";
    const textarea = document.createElement("textarea");
    textarea.id = "book-requests";
    textarea.name = "requests";
    textarea.rows = 3;
    textarea.maxLength = 500;
    state.messages.requests = BookingWindow.message("requests");
    textarea.setAttribute("aria-describedby", state.messages.requests.id);
    wrap.append(label, textarea, state.messages.requests);
    return wrap;
  }

  static submit(state, box, event) {
    event.preventDefault();
    if (state.done) return;
    const details = {};
    for (const field of BookingWindow.FIELDS) {
      details[field.name] = state.form.elements[field.name].value;
    }
    details.arrival = state.form.elements.arrival.value;
    details.requests = state.form.elements.requests.value;
    const errors = StayRules.checkGuest(details);
    BookingWindow.showErrors(state, errors);
    if (Object.keys(errors).length > 0) return;
    const placed = state.book.place(state.stay, details);
    if (placed.errors) {
      BookingWindow.showErrors(state, { request: Object.values(placed.errors).join(" ") });
      return;
    }
    SavedStays.save(placed.booking);
    state.done = true;
    box.replaceChildren(BookingWindow.confirmation(state, placed.booking));
    state.resolve(BookingWindow.describe(placed.booking));
  }

  static showErrors(state, errors) {
    let first = null;
    for (const name of Object.keys(state.messages)) {
      const text = errors[name] || "";
      state.messages[name].textContent = text;
      state.messages[name].hidden = !text;
      const input = state.form.elements[name];
      if (input) {
        input.setAttribute("aria-invalid", text ? "true" : "false");
        if (text && !first) first = input;
      }
    }
    first?.focus();
  }

  static confirmation(state, booking) {
    const box = BookingWindow.element("section", "", "confirmation");
    box.append(
      BookingWindow.element("h2", "Booking requested"),
      BookingWindow.element("p", "Your confirmation code is"),
      BookingWindow.element("p", booking.code, "code"),
      BookingWindow.summary(BookingFacts.summaryRows(booking.stay, booking.guest, booking.quote)),
      BookingWindow.element(
        "p",
        `This window closes now. The chat on ${state.caller} shows you the code too, and its assistant cannot see it.`,
        "note",
      ),
    );
    return box;
  }

  static cancel(state, box) {
    if (state.done) return;
    state.done = true;
    const notice = BookingWindow.element("section", "", "panel");
    notice.append(
      BookingWindow.element("h2", "Cancelled"),
      BookingWindow.element("p", `Nothing was booked. This window closes now, and the chat on ${state.caller} carries on.`),
    );
    box.replaceChildren(notice);
    state.resolve({
      ok: false,
      reason: "The visitor cancelled in the booking window. Nothing was booked.",
    });
  }

  /**
   * Describe the booking for the calling assistant. It leaves out the visitor's name,
   * email, phone, arrival and requests. The code goes in sly_data, which the runtime
   * removes before any model sees the result.
   */
  static describe(booking) {
    return {
      ok: true,
      status: booking.status,
      room: GuesthouseData.findById(GuesthouseData.ROOMS, booking.stay.roomId).name,
      dates: BookingFacts.dates(booking.stay, booking.quote.nights),
      guests: booking.stay.guests,
      extras: BookingFacts.extraNames(booking.stay.extras),
      total: PriceCalculator.money(booking.quote.total),
      cancellation: BookingFacts.cancellation(ReservationBook.cancellationTerms(booking)),
      note: "Booking request made. The visitor checked it and typed their details in this site's window, which has now closed. Their chat shows them the confirmation code privately.",
      sly_data: {
        stay_code: booking.code,
      },
    };
  }

  static hostOf(origin) {
    try {
      return new URL(origin).host;
    } catch {
      return "another site";
    }
  }

  static element(tag, text, className = "") {
    const element = document.createElement(tag);
    element.textContent = text;
    if (className) element.className = className;
    return element;
  }

  static message(name) {
    const line = BookingWindow.element("p", "", "field-error");
    line.id = `book-${name}-error`;
    line.hidden = true;
    return line;
  }
}
