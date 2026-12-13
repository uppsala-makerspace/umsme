import { Meteor } from "meteor/meteor";
import React, { useState, useEffect, useCallback } from "react";
import { Navigate, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import Layout from "/imports/components/Layout/Layout";
import StoreItem from "./StoreItem.jsx";
import { useSignedIn } from "../../activities/components/useSignedIn";

// Module-level cache for the terms, keyed by language — the same trick
// paymentSelection uses, so opening several items does not refetch the text.
const termsCache = {};

export default () => {
  const { code } = useParams();
  // The event one came from, to pay for it (?event=).
  const [searchParams] = useSearchParams();
  const eventId = searchParams.get("event") || null;
  // The course semester whose fee to pay (?semester=), from its course's page.
  const semesterId = searchParams.get("semester") || null;
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { user, userId, loggingIn } = useSignedIn();
  const [loading, setLoading] = useState(true);
  const [item, setItem] = useState(null);
  const [termsContent, setTermsContent] = useState(null);
  const [error, setError] = useState(null);
  const [isPaying, setIsPaying] = useState(false);

  const lang = i18n.language === "sv" ? "sv" : "en";
  const swishSettings = Meteor.settings?.public?.swish;
  const disabledMessage = swishSettings?.disabled === true
    ? (swishSettings?.disabledMessage?.[lang] || swishSettings?.disabledMessage?.en || t("paymentsDisabled"))
    : null;

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      const result = await Meteor.callAsync("store.getItem", code, eventId, semesterId);
      setItem(result);
      // Sequential, never Promise.all — see app/CLAUDE.md.
      if (termsCache[lang]) {
        setTermsContent(termsCache[lang]);
      } else {
        const terms = await Meteor.callAsync("texts.termsOfPurchaseStore", lang);
        if (terms) {
          termsCache[lang] = terms;
          setTermsContent(terms);
        }
      }
      setError(null);
    } catch (err) {
      setError(err.reason || err.message);
    } finally {
      setLoading(false);
    }
  }, [code, lang, eventId, semesterId]);

  useEffect(() => {
    if (!user) return;
    fetchData();
  }, [user?._id, fetchData]);

  const handleBuy = useCallback(
    async (method, { amount, comment, eventId: forEvent, semesterId: forSemester, participantIds }) => {
      setIsPaying(true);
      setError(null);
      try {
        const { externalId, paymentrequesttoken } = await Meteor.callAsync(
          "store.initiate",
          code,
          { amount, comment, eventId: forEvent, ...(forSemester ? { semesterId: forSemester, participantIds } : {}) }
        );

        if (method === "qr") {
          const qrCode = await Meteor.callAsync("payment.getQrCode", paymentrequesttoken);
          navigate(`/initiatedPayment/${externalId}`, { state: { qrCode } });
          return;
        }

        const callbackUrl = `${window.location.origin}/initiatedPayment/${externalId}`;
        const deepLink =
          `swish://paymentrequest?token=${paymentrequesttoken}` +
          `&callbackurl=${encodeURIComponent(callbackUrl)}`;
        navigate(`/initiatedPayment/${externalId}`);
        window.location.href = deepLink;
      } catch (err) {
        console.error("Error initiating purchase:", err);
        setError(
          err.error === "payment-service-unavailable"
            ? t("paymentServiceUnavailable")
            : err.reason || err.message
        );
        setIsPaying(false);
      }
    },
    [code, navigate, t]
  );

  // A link opened directly (a QR code, a course's page) resumes the sign-in first.
  if (!userId && !loggingIn) {
    return <Navigate to="/login" />;
  }

  return (
    <Layout>
      <StoreItem
        loading={loading}
        error={error}
        item={item}
        termsContent={termsContent}
        isPaying={isPaying}
        disabledMessage={disabledMessage}
        eventId={eventId}
        onBuy={handleBuy}
      />
    </Layout>
  );
};
