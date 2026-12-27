import { Meteor } from "meteor/meteor";
import React, { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { errorText } from "../todo/components/format";
import AreaCards from "./AreaCards.jsx";

/**
 * The cards on a workshop's, area of interest's or course's page
 * (`workshopId`) or a group's (`groupId`): the events' and activities'
 * numbers, then Att göra's, fetched once the page itself is, one call after
 * the other as the app's calls must be.
 */
const AreaCardsContainer = ({ workshopId, groupId }) => {
  const { t } = useTranslation();
  const [activities, setActivities] = useState(null);
  const [todo, setTodo] = useState(null);
  const [error, setError] = useState(null);
  useEffect(() => {
    let current = true;
    const where = workshopId ? { workshopId } : { groupId };
    (async () => {
      try {
        const found = await Meteor.callAsync("activities.section", where);
        if (!current) return;
        setActivities(found);
        const ofTodo = await Meteor.callAsync("todo.section", where);
        if (current) { setTodo(ofTodo); setError(null); }
      } catch (err) {
        if (current) setError(errorText(t, err));
      }
    })();
    return () => { current = false; };
  }, [workshopId, groupId]);
  return <AreaCards activities={activities} todo={todo} error={error} />;
};

export default AreaCardsContainer;
