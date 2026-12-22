import { Meteor } from "meteor/meteor";
import React, { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { errorText } from "../components/format";
import TodoSection from "./TodoSection.jsx";

/**
 * Att göra on a workshop's, area of interest's or course's page
 * (`workshopId`) or a group's (`groupId`): fetched once the page itself is,
 * so that the app's calls go one after the other.
 */
const TodoSectionContainer = ({ workshopId, groupId }) => {
  const { t } = useTranslation();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  useEffect(() => {
    let current = true;
    Meteor.callAsync("todo.section", workshopId ? { workshopId } : { groupId })
      .then((result) => { if (current) { setData(result); setError(null); } })
      .catch((err) => { if (current) setError(errorText(t, err)); });
    return () => { current = false; };
  }, [workshopId, groupId]);
  return <TodoSection data={data} error={error} />;
};

export default TodoSectionContainer;
