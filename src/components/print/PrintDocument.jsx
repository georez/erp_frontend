'use client';

import useSWR from 'swr';
import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { fetchJson } from '@/utils/fetchJson';
import { Big, RoundingMode } from 'bigdecimal.js';
import {
  AMOUNT_DECIMALS, formatAmount, formatDecimal, formatInvoiceAmount, invoiceRounded,
} from '@/utils/decimals';

const SETTINGS_URL = '/api/settings';
const LOGO_URL = '/api/settings/logo';
const WATERMARK_URL = '/api/settings/watermark';

/**
 * A quantity or a percent as printed (decimal text from the backend): exactly, with every decimal it has and none it
 * doesn't, thousands separators, read left to right: "16.667", "1,200".
 */
export function Num({ value }) {
  return <bdi dir="ltr">{formatDecimal(Big(value))}</bdi>;
}

/**
 * Whether the printout is an invoice's (sales and purchase invoices and their returns): PrintDocument's invoice. An
 * invoice prints its amounts in piasters; other printouts print them exactly.
 */
const InvoiceAmounts = createContext(false);

/**
 * An amount of money as printed, read left to right, without trailing zeros: on an invoice rounded half up to piasters
 * ("5,499.98", "66"); on other printouts exactly ("12.3456789"), a long one free to break at its decimal point
 * rather than run out of its column.
 */
export function Amount({ value }) {
  const invoice = useContext(InvoiceAmounts);
  if (invoice) {
    return <bdi dir="ltr">{formatInvoiceAmount(value)}</bdi>;
  }
  const [integer, fraction] = formatAmount(value).split('.');
  return <bdi dir="ltr">{integer}{fraction && <><wbr />.{fraction}</>}</bdi>;
}

/**
 * A customer's or supplier's balance as printed (debits less credits, as their statement keeps it): as an amount is
 * (Amount), without a sign, then the side it's on: "1,200 مدين" (they owe it), "94,854.6 دائن" (it's owed to them), "0".
 */
export function Balance({ value }) {
  const invoice = useContext(InvoiceAmounts);
  // Its side as the amount shows: rounded as it's printed
  const shown = invoice ? invoiceRounded(value)
    : Big(String(value ?? '0')).setScale(AMOUNT_DECIMALS, RoundingMode.HALF_UP);
  let side = '';
  if (shown.signum() > 0) {
    side = ' مدين';
  } else if (shown.signum() < 0) {
    side = ' دائن';
  }
  return <><Amount value={shown.abs().toPlainString()} />{side}</>;
}

/**
 * What a printout's parts still load before the print dialog opens (a signature's full name): PrintDocument counts
 * them. A ref, not state: a part's effect holds it before PrintDocument's own effect (a child's run first) decides to
 * print, in the same commit; a release renders PrintDocument again, to print once nothing is held.
 */
const PrintHolds = createContext(null);

/** Holds the print dialog back while holding is true (a part of the printout still loading). */
export function useHoldPrint(holding) {
  const holds = useContext(PrintHolds);
  useEffect(() => {
    if (!holding || !holds) {
      return undefined;
    }
    holds.hold();
    return () => holds.release();
  }, [holding, holds]);
}

/** A username as printed: the user's full name (the users page), or the username when they have none. */
function useDisplayName(username) {
  const url = username ? `/api/user-names?${new URLSearchParams({ usernames: username })}` : null;
  const { data, error } = useSWR(url, fetchJson, { revalidateOnFocus: false });
  useHoldPrint(url != null && data === undefined && error === undefined);
  return data?.[username] ?? username;
}

/** The text as a CSS string's content, between double quotes; "<" escaped too, so it can't end the <style> element. */
const cssString = (text) => String(text).replace(/[\\"]/g, '\\$&').replace(/</g, '\\3c ').replace(/[\r\n]+/g, ' ');

/**
 * The end of a printout: a signature (the recipient's by default), room for the company's stamp, and who prepared it.
 *
 * @param preparedLabel "أعدها" for a فاتورة, "أعده" for a سند or a مرتجع
 * @param preparedBy    the username of who posted it (or created it, a draft): printed as their full name
 * @param signedBy      whose signature: "المستلم" unless said otherwise; a list for several, one under the other (a
 *                      transfer's two warehouse keepers)
 */
export function Signatures({ preparedLabel, preparedBy, signedBy = 'المستلم' }) {
  const signers = Array.isArray(signedBy) ? signedBy : [signedBy];
  const preparedName = useDisplayName(preparedBy);
  return <div className="signatures">
    <div className="signature">
      {signers.map((signer) => <div key={signer}>توقيع {signer}: ....................</div>)}
    </div>
    <div className="stamp" aria-hidden="true" />
    <div className="signature">{preparedLabel}: {preparedName}</div>
  </div>;
}

/**
 * A label and its number (a phone, a registration number), kept on one line, the number left to right as it's
 * written: "0225678900 - 01112223334" or "512-334-876" in the order it was typed.
 */
function Labelled({ label, number }) {
  return <span className="nowrap">{label}: <bdi dir="ltr">{number}</bdi></span>;
}

/**
 * A printed document on A5 paper (app/(print)/print.css): the company's details and logo (the settings page), the
 * document's title and number, the customer or supplier, the document's details, then its own content (children).
 * Every page ends with the document's title and number, the customer's or supplier's name, and "صفحة X من Y". A draft
 * is marked مسودة across every page, a reversed document معكوس. The company's watermark image, when it has one, is faint in
 * the middle of every page, and its note (both from the settings page) comes after the document.
 *
 * The print dialog opens by itself once the document, the company's details and the logo have loaded; ?print=no in
 * the address stops it (to look at the page first). Closing the dialog leaves the page, with a button to print again.
 *
 * @param title   e.g. "فاتورة مبيعات"
 * @param number  the document's number; null while it loads
 * @param mark    across every page and under the number: "مسودة" for a draft, "معكوس" for a reversed document; none
 *                for a document that stands
 * @param party   { label, contact: { name, address, phone, taxRegistrationNo } }: e.g. the customer; none for a
 *                document without one (a payment of an expense)
 * @param details [{ label, value }]: the date, the warehouse...
 * @param error   the document's loading error, shown instead of it
 * @param invoice whether it's an invoice's printout (sales and purchase invoices and their returns): its amounts in
 *                piasters (Amount); other printouts' are exact
 */
export default function PrintDocument({ title, number, mark, party, details = [], error, invoice = false, children }) {
  const { data: company, error: companyError } = useSWR(SETTINGS_URL, fetchJson, { revalidateOnFocus: false });
  const [logoSettled, setLogoSettled] = useState(false);
  const [watermarkSettled, setWatermarkSettled] = useState(false);
  const printed = useRef(false);
  const heldRef = useRef(0);
  const [releases, setReleases] = useState(0);
  const holds = useMemo(() => ({
    hold: () => {
      heldRef.current += 1;
    },
    release: () => {
      heldRef.current -= 1;
      setReleases((count) => count + 1);
    },
  }), []);
  const loaded = number != null && company != null;
  const readyToPrint = loaded && (!company.hasLogo || logoSettled) && (!company.hasWatermark || watermarkSettled);

  // The tab's title, which is also the name "Save as PDF" offers
  useEffect(() => {
    if (number != null) {
      document.title = `${title} ${number}`;
    }
  }, [title, number]);

  useEffect(() => {
    if (!readyToPrint || heldRef.current > 0 || printed.current
      || new URLSearchParams(window.location.search).get('print') === 'no') {
      return;
    }
    printed.current = true;
    // After the font has loaded, or the first pages would be laid out in another font
    document.fonts.ready.then(() => window.print());
  }, [readyToPrint, releases]);

  const loadError = error ?? companyError;
  if (loadError) {
    return <div className="message" role="alert">{loadError.message}</div>;
  }
  if (!loaded) {
    return <div className="message">جاري التحميل…</div>;
  }

  const contact = party?.contact;
  const footer = [`${title} رقم ${number}`, contact?.name, 'صفحة '].filter(Boolean).join(' - ');

  return <PrintHolds.Provider value={holds}><InvoiceAmounts.Provider value={invoice}>
    <div className="toolbar no-print">
      <button type="button" onClick={() => window.print()}>طباعة</button>
      <span className="hint">ورق A5 طولي؛ ألغِ &quot;الرؤوس والتذييلات&quot; في إعدادات الطباعة</span>
      {!company.companyName && <span className="warning">أدخل بيانات الشركة من صفحة الإعدادات</span>}
    </div>
    {/* Every page's foot: the margin boxes of @page, which only CSS can fill */}
    <style>{`@page { @bottom-center {
      content: "${cssString(footer)}" counter(page) " من " counter(pages);
      font-family: var(--font-cairo), sans-serif; font-size: 7.5pt; color: #555; } }`}</style>

    <div className={invoice ? 'sheet' : 'sheet exact-amounts'}>
      {company.hasWatermark &&
        // eslint-disable-next-line @next/next/no-img-element -- the backend's image, not a static one
        <img className="watermark-image" src={WATERMARK_URL} alt="" aria-hidden="true"
          onLoad={() => setWatermarkSettled(true)} onError={() => setWatermarkSettled(true)} />}
      {mark && <div className="watermark" aria-hidden="true">{mark}</div>}

      <header className="head">
        <div className="company">
          {company.companyName && <div className="company-name">{company.companyName}</div>}
          {company.companyAddress && <div className="company-line">{company.companyAddress}</div>}
          {company.companyPhones && <div className="company-line">
            <Labelled label="ت" number={company.companyPhones} />
          </div>}
          {company.companyTaxRegistrationNo && <div className="company-line">
            <Labelled label="رقم التسجيل الضريبي" number={company.companyTaxRegistrationNo} />
          </div>}
          {company.companyCommercialRegisterNo && <div className="company-line">
            <Labelled label="سجل تجاري" number={company.companyCommercialRegisterNo} />
          </div>}
        </div>
        <div className="doc-title">
          <h1>{title}</h1>
          <div>رقم <strong>{number}</strong></div>
          {mark && <div className="draft-tag">{mark}</div>}
        </div>
        {company.hasLogo &&
          // eslint-disable-next-line @next/next/no-img-element -- the backend's image, not a static one
          <img className="logo" src={LOGO_URL} alt="" onLoad={() => setLogoSettled(true)}
            onError={() => setLogoSettled(true)} />}
      </header>

      <section className="info">
        {contact ? <div className="party">
          <span className="party-label">{party.label}: </span>
          <span className="party-name">{contact.name}</span>
          {contact.address && <div>{contact.address}</div>}
          {contact.phone && <div><Labelled label="ت" number={contact.phone} /></div>}
          {contact.taxRegistrationNo && <div>
            <Labelled label="رقم التسجيل الضريبي" number={contact.taxRegistrationNo} />
          </div>}
        </div> : <div className="party-none" />}
        <table className="meta">
          <tbody>
            {details.map(({ label, value }) => <tr key={label}><th>{label}</th><td>{value}</td></tr>)}
          </tbody>
        </table>
      </section>

      {children}

      {company.printNote && <p className="print-note">{company.printNote}</p>}
    </div>
  </InvoiceAmounts.Provider></PrintHolds.Provider>;
}
