import React from "react";
import PropTypes from "prop-types";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { CheckCircleIcon } from "@heroicons/react/24/solid";
import { localized } from "/imports/common/lib/groupRules";
import Card from "./Card";

/**
 * Paying for an event, as the member looking at it sees it (eventPaymentFor
 * on the server): that they have paid, and the web shop item to pay with,
 * opened with the event chosen. Nothing when it is free for them and unpaid.
 */
const PaymentBox = ({ payment, eventId }) => {
  const { t, i18n } = useTranslation();
  const lang = i18n.language || "sv";
  if (!payment) return null;
  const link = payment.code && (
    <Link
      to={`/store/${payment.code}?event=${eventId}`}
      className={payment.paid
        ? "text-sm font-semibold text-brand-green no-underline hover:underline"
        : "inline-block rounded-lg bg-brand-green text-white font-semibold py-2 px-4 no-underline hover:opacity-90"}
    >
      {t(payment.paid ? "eventPayAgain" : "eventPayInShop")}
    </Link>
  );
  return (
    <Card title={t("eventPaymentHeading")} kind="event">
      {payment.paid ? (
        <div className="flex flex-wrap items-center gap-3">
          <p className="m-0 flex items-center gap-2 font-semibold text-green-700">
            <CheckCircleIcon className="w-5 h-5" aria-hidden="true" />
            {t("eventPaid")}
          </p>
          {link && <span className="ml-auto">{link}</span>}
        </div>
      ) : (
        <>
          <p className="m-0 mb-3 text-sm text-gray-700">{t("eventToPay", { item: localized(payment.name, lang) })}</p>
          {link}
        </>
      )}
    </Card>
  );
};

PaymentBox.propTypes = {
  payment: PropTypes.shape({ paid: PropTypes.bool, code: PropTypes.string, name: PropTypes.object }),
  eventId: PropTypes.string.isRequired,
};

export default PaymentBox;
