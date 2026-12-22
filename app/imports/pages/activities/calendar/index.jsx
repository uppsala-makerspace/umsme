import { Meteor } from "meteor/meteor";
import React, { useState, useEffect, useRef } from "react";
import { Navigate, useSearchParams } from "react-router-dom";
import Layout from "/imports/components/Layout/Layout";
import { useSignedIn } from "../components/useSignedIn";
import Calendar from "./Calendar.jsx";

// How long the search waits after the last key before asking the server.
const SEARCH_DELAY = 300;

/**
 * /calendar[?when=past&mine=1&place=…]: the filter is in the address, so
 * that going back from an event lands where one was (the old `?when=mine`
 * is those to come among one's registrations). The search is not. The
 * server filters, so that Load more goes on where the page ended; the first
 * page also brings what the filter on area or group offers.
 */
export default () => {
  const { user, userId, loggingIn } = useSignedIn();
  const [params, setParams] = useSearchParams();
  const when = params.get("when") === "past" ? "past" : "upcoming";
  const mine = params.get("mine") === "1" || params.get("when") === "mine";
  const place = params.get("place") || "";
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [canCreateEvent, setCanCreateEvent] = useState(false);
  const [places, setPlaces] = useState({ areas: [], groups: [] });
  const [events, setEvents] = useState([]);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  // The latest request: an answer to an earlier one (an older search) is dropped.
  const latest = useRef(0);

  // A step in the address, not in the history: back leaves the page.
  const filter = (next) => setParams((current) => {
    const out = new URLSearchParams(current);
    if (next.when === "past") out.set("when", "past"); else out.delete("when");
    if (next.mine) out.set("mine", "1"); else out.delete("mine");
    if (next.place) out.set("place", next.place); else out.delete("place");
    return out;
  }, { replace: true });

  useEffect(() => {
    const timer = setTimeout(() => setQuery(search.trim()), SEARCH_DELAY);
    return () => clearTimeout(timer);
  }, [search]);

  // The first page, and the first time also whether one may add events;
  // one call after the other, as the app's calls must be.
  const asked = useRef(false);
  const filters = { mine, place, search: query };
  useEffect(() => {
    if (!user) return;
    const request = ++latest.current;
    setLoading(true);
    (async () => {
      try {
        const page = await Meteor.callAsync("events.list", when, 0, filters);
        if (request !== latest.current) return;
        setEvents(page.events);
        setHasMore(page.more);
        if (page.places) setPlaces(page.places);
      } catch (error) {
        console.error("Error fetching events:", error);
      } finally {
        if (request === latest.current) setLoading(false);
      }
      if (asked.current) return;
      asked.current = true;
      try {
        setCanCreateEvent(await Meteor.callAsync("events.mayCreate"));
      } catch (error) {
        console.error("Error asking about new events:", error);
      }
    })();
  }, [user?._id, when, mine, place, query]);

  const loadMore = async () => {
    setLoadingMore(true);
    try {
      const page = await Meteor.callAsync("events.list", when, events.length, filters);
      setEvents((current) => [...current, ...page.events]);
      setHasMore(page.more);
    } catch (error) {
      console.error("Error fetching events:", error);
    } finally {
      setLoadingMore(false);
    }
  };

  if (!userId && !loggingIn) {
    return <Navigate to="/login" />;
  }

  return (
    <Layout>
      <Calendar
        when={when} mine={mine} place={place} onFilter={filter} search={search} onSearch={setSearch} places={places}
        canCreateEvent={canCreateEvent}
        events={events} loading={loading} hasMore={hasMore} loadingMore={loadingMore} onLoadMore={loadMore}
      />
    </Layout>
  );
};
