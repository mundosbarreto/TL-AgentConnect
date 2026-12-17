// The bookings made in this site's bridge booking windows, kept so that a later window
// can see that the room is already taken.

import { ReservationBook } from "../js/reservation-book.js";

/**
 * Keeps bookings made through the action bridge in localStorage on this site's origin.
 * Each window starts a fresh reservation book, so without this a booking would live only
 * in the window that made it. A real site would keep them on its own server.
 */
export class SavedStays {
  static KEY = "beloi-beach-bridge-bookings-v1";

  /**
   * Read the saved bridge bookings.
   *
   * :return: The bookings, or an empty list when none are saved or storage is blocked.
   */
  static all() {
    try {
      const list = JSON.parse(localStorage.getItem(SavedStays.KEY) || "[]");
      return Array.isArray(list) ? list : [];
    } catch {
      return [];
    }
  }

  /**
   * Save a booking, replacing an earlier copy with the same code.
   *
   * :param booking: The booking, as the reservation book keeps it.
   */
  static save(booking) {
    try {
      const kept = SavedStays.all().filter((saved) => saved.code !== booking.code);
      kept.push({
        code: booking.code,
        status: booking.status,
        stay: booking.stay,
        guest: booking.guest,
        quote: booking.quote,
        cancellationFee: booking.cancellationFee,
      });
      localStorage.setItem(SavedStays.KEY, JSON.stringify(kept));
    } catch {
      // Storage is blocked: the booking still stands in this window, but a later window
      // cannot see it.
    }
  }

  /**
   * Add the saved bridge bookings to a reservation book, so availability checks count
   * them as taken.
   *
   * :param book: A reservation book.
   */
  static addTo(book) {
    for (const saved of SavedStays.all()) {
      const exists = book.bookings.some((booking) => booking.code === saved.code);
      if (!exists) {
        book.bookings.push(ReservationBook.record(saved.code, saved.stay, saved.guest));
      }
    }
  }
}
