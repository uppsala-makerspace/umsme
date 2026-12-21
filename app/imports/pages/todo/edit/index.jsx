import { Meteor } from "meteor/meteor";
import React, { useEffect, useRef, useState } from "react";
import { Navigate, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import Layout from "/imports/components/Layout/Layout";
import MainContent from "/imports/components/MainContent";
import Loader from "/imports/components/Loader";
import { useSignedIn } from "../../activities/components/useSignedIn";
import { useImage } from "../../activities/components/useImage";
import { errorText, itemPath } from "../components/format";
import { todoValues, todoFields } from "../components/todoValues";
import TodoEditForm from "./TodoEditForm.jsx";

const KINDS = ["task", "routine"];
const method = (kind, what) => `todo.${what}${kind === "task" ? "Task" : "Routine"}`;
const asImage = (image) => (image ? { imageBase64: image.base64, mimeType: image.mimeType } : null);
// The image as useImage shows it: the task's own, or its routine's.
const shownOf = (loaded) => ({ url: loaded.imageUrl, own: !!loaded.own.imageFileId });

/**
 * /todo/new/:kind[?group=…&workshop=…] and /todo/:kind/:id/edit: write a new
 * routine or task, or change one, for those who may.
 */
export default () => {
  const { kind, id } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { user, userId, loggingIn } = useSignedIn();
  const [choices, setChoices] = useState(null);
  const [view, setView] = useState(null);
  const [values, setValues] = useState(null);
  const [contacts, setContacts] = useState([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  // The page as it now is: its own values, last change and image.
  const loadView = async () => {
    const loaded = await Meteor.callAsync(kind === "task" ? "todo.task" : "todo.routine", id);
    setView(loaded);
    return loaded;
  };
  const setImage = `${method(kind, "set")}Image`;
  const image = useImage({
    docId: id,
    // After a change of image the page is read again, for its new last change too.
    load: async () => shownOf(await loadView()),
    upload: (docId, picked) => Meteor.callAsync(setImage, docId, asImage(picked)),
    removeFrom: (docId) => Meteor.callAsync(setImage, docId, null),
  });

  useEffect(() => {
    if (!user || !KINDS.includes(kind)) return;
    (async () => {
      try {
        // Whether one may edit first: the choices are for those who may.
        const loaded = id ? await loadView() : null;
        if (loaded && !loaded.actions.includes("edit")) {
          navigate(itemPath({ kind, _id: id }), { replace: true });
          return;
        }
        setChoices(await Meteor.callAsync("todo.choices"));
        if (loaded) {
          image.setShown(shownOf(loaded));
          setValues(todoValues(loaded.own));
        } else {
          setValues(todoValues(null, { groupId: params.get("group") || "", workshopId: params.get("workshop") || "" }));
        }
      } catch (err) {
        setError(errorText(t, err));
      }
    })();
  }, [user?._id, kind, id]);

  // Whom one may name as whom to ask follows the group; only the answer for
  // the group last chosen counts.
  const groupId = view?.routineFields ? view.routineFields.groupId : values?.groupId;
  const asked = useRef(0);
  useEffect(() => {
    if (!user || values === null) return;
    const ask = ++asked.current;
    Meteor.callAsync("todo.contactChoices", groupId || null, null)
      .then((found) => ask === asked.current && setContacts(found), () => ask === asked.current && setContacts([]));
  }, [user?._id, groupId, values === null]);

  if (!userId && !loggingIn) return <Navigate to="/login" />;
  if (!KINDS.includes(kind)) return <Navigate to="/todo" replace />;

  const back = id ? itemPath({ kind, _id: id }) : "/todo";
  const submit = async (mode) => {
    setSaving(true);
    setError(null);
    try {
      if (id) {
        await Meteor.callAsync(method(kind, "update"), id, todoFields(values, { inherit: !!view.routineFields }), view.own.updatedAt ?? null);
        navigate(back, { replace: true });
      } else {
        const fields = { ...todoFields(values), image: asImage(image.pending) || undefined };
        const created = await Meteor.callAsync(method(kind, "create"), fields, mode);
        navigate(itemPath({ kind, _id: created }), { replace: true });
      }
    } catch (err) {
      setError(errorText(t, err));
      setSaving(false);
    }
  };

  return (
    <Layout>
      <MainContent>
        {!values || !choices ? (
          error ? <p className="text-center text-red-600 p-8">{error}</p> : <Loader />
        ) : (
          <TodoEditForm
            kind={kind} isNew={!id} values={values} choices={choices} contacts={contacts}
            routine={view?.routineFields ? { fields: view.routineFields, name: view.routineName } : null}
            image={{ ...image.card, inherited: !!id && !!image.card.imageUrl && !image.card.own }}
            saving={saving || image.card.busy} error={error}
            onChange={(field, value) => setValues((v) => ({ ...v, [field]: value }))}
            onSubmit={submit} onCancel={() => navigate(back)}
          />
        )}
      </MainContent>
    </Layout>
  );
};
