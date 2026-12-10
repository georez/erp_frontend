'use client';

import { useContext, useEffect, useMemo, useState } from 'react';
import { AuthContext } from '@/components/AuthProvider';
import { useUpdateOpenForms } from '@/utils/useUpdateSearchParams';
import { paramOrderProblem, parseJsonObject, selectReportParams, validateReportParams } from '@/utils/reportutils';
import { executeReport, fetchReportMetadata } from './reportApi';

/** All of a report's rows: a page of its own has no query builder. */
const ALL_ROWS = { combinator: 'and', rules: [] };

/**
 * The URL of a report page (e.g. "trial-balance") that runs at once with the given params: what Run writes, and what
 * a link from another page opens (the trial balance's account → its statement). A new requestTime, so the same params
 * run again.
 *
 * A number (a link's id) goes in as text, as the page's form holds it: Run checks the form's values, and an id field
 * takes text only.
 *
 * @param {string} page  the page's path under /dashboard (urlToComponentMap)
 * @param {string} formTitle
 * @param {object} params  the report's param values by name
 */
export function reportPageUrl(page, formTitle, params) {
  const asFormValues = Object.fromEntries(Object.entries(params)
    .map(([name, value]) => [name, typeof value === 'number' ? String(value) : value]));
  return `/dashboard/${page}?formTitle=${encodeURIComponent(formTitle)}`
    + `&params=${encodeURIComponent(JSON.stringify(asFormValues))}&execute=true&requestTime=${Date.now()}`;
}

/** A day as a date param takes it: "2026-11-05". */
function isoDay(day) {
  const twoDigits = (number) => String(number).padStart(2, '0');
  return `${day.getFullYear()}-${twoDigits(day.getMonth() + 1)}-${twoDigits(day.getDate())}`;
}

/** The current month up to today, in the browser's time zone: the period a new report page starts with. */
export function monthToDate() {
  const today = new Date();
  return { p_from_date: `${isoDay(today).slice(0, 8)}01`, p_to_date: isoDay(today) };
}

/** The current year up to today, in the browser's time zone: the period an income statement starts with. */
export function yearToDate() {
  const today = new Date();
  return { p_from_date: `${today.getFullYear()}-01-01`, p_to_date: isoDay(today) };
}

/** Today, in the browser's time zone: the day a balance sheet starts at. */
export function today() {
  return { p_date: isoDay(new Date()) };
}

/** Loads a report's metadata once: its params' form fields, its totals, its columns' links. */
function useReportMetadata(reportName) {
  const [metadata, setMetadata] = useState(null);
  const [loadError, setLoadError] = useState('');
  useEffect(() => {
    let cancelled = false;
    fetchReportMetadata(reportName)
      .then((loaded) => {
        if (!cancelled) {
          setMetadata(loaded);
        }
      })
      .catch((error) => {
        console.error('Report metadata error:', error);
        if (!cancelled) {
          setLoadError(error.fromBackend ? error.message : 'تعذر تحميل التقرير.');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [reportName]);
  return { metadata, loadError };
}

/**
 * A report shown on a page of its own (the trial balance, the account statement): its params in a form, Run, and the
 * rows. Like the report screen, the page's state is in its dashboard URL: `params` (JSON-encoded), `execute` ("true"
 * once run) and `requestTime` (new on every Run), so a link reopens the same report and runs it. The rows come from
 * the report route, like any report's.
 *
 * @param {object} options
 * @param {string} options.reportName  the backend report (resources/reports)
 * @param {string} options.page  the page's path under /dashboard
 * @param {string} options.formId  the dashboard window, for its URL
 * @param {string} options.formTitle
 * @param {string} [options.params]  from the URL: the params the page was opened or last run with
 * @param {string} [options.execute]  from the URL
 * @param {string} [options.requestTime]  from the URL
 * @param {object} options.initialParams  the form's values when the URL has none
 */
export function useReportPage({ reportName, page, formId, formTitle, params, execute, requestTime, initialParams }) {
  const updateOpenFormsUrl = useUpdateOpenForms(formId);
  const { metadata, loadError } = useReportMetadata(reportName);
  const paramFields = useMemo(() => metadata?.params ?? [], [metadata]);

  // The params being edited: from the URL, or the initial ones; read again when the URL's change (Back, Forward), so
  // the form shows what the rows are of. Set during render, so the form never shows the old ones first:
  // https://react.dev/learn/you-might-not-need-an-effect#adjusting-some-state-when-a-prop-changes
  const [paramValues, setParamValues] = useState(() => parseJsonObject(params, initialParams));
  const [paramsReadFrom, setParamsReadFrom] = useState(params);
  if (params !== paramsReadFrom) {
    setParamsReadFrom(params);
    setParamValues(parseJsonObject(params, initialParams));
  }
  const [paramValidity, setParamValidity] = useState({});
  const [showParamErrors, setShowParamErrors] = useState(false);
  const [paramsError, setParamsError] = useState('');

  const { rows, hasRun, loading, runError, clearRunError } = useReportRun({
    reportName, reportParams: parseJsonObject(params, {}), execute, requestTime, ready: metadata != null,
  });

  /** Run: checks the params (the fields show what's wrong), then writes them into the URL, which runs them. */
  const handleRun = () => {
    const validity = validateReportParams(paramFields, paramValues);
    setParamValidity(validity);
    if (!Object.values(validity).every(Boolean)) {
      setShowParamErrors(true);
      setParamsError(paramOrderProblem(paramFields, paramValues) ?? '');
      clearRunError();
      return;
    }
    setParamsError('');
    updateOpenFormsUrl(reportPageUrl(page, formTitle, selectReportParams(paramFields, paramValues)));
  };

  return {
    reportName,
    // The params the rows were run with (the URL's), for what a printout or an Excel file says they're of
    runParams: parseJsonObject(params, {}),
    metadata,
    loadError,
    paramForm: { paramFields, paramValues, setParamValues, paramValidity, setParamValidity, showParamErrors },
    rows,
    hasRun,
    loading,
    runError: paramsError || runError,
    clearRunError: () => {
      setParamsError('');
      clearRunError();
    },
    handleRun,
  };
}

/**
 * Runs a report when the page's URL asks for it (execute "true"), and again on every Run (requestTime changes), once
 * it's ready (e.g. its page's metadata is in). A newer run discards the result of an older one still in flight. A page
 * that shows more than one report runs each with this, from the same URL.
 *
 * @param {object} options
 * @param {string} options.reportName
 * @param {object} options.reportParams  the report's param values by name
 * @param {string} [options.execute]  from the URL
 * @param {string} [options.requestTime]  from the URL
 * @param {boolean} [options.ready]  false to wait
 */
export function useReportRun({ reportName, reportParams, execute, requestTime, ready = true }) {
  const { csrfFetch } = useContext(AuthContext);
  const [rows, setRows] = useState([]);
  const [hasRun, setHasRun] = useState(false);
  const [loading, setLoading] = useState(false);
  const [runError, setRunError] = useState('');

  // The params as text, so a new object with the same values doesn't run the report again
  const paramsText = JSON.stringify(reportParams);
  const shouldExecute = execute === 'true';
  useEffect(() => {
    if (!shouldExecute || !ready) {
      return undefined;
    }
    let cancelled = false;
    const run = async () => {
      setLoading(true);
      setRunError('');
      try {
        const result = await executeReport({
          csrfFetch, reportName, query: ALL_ROWS, reportParams: JSON.parse(paramsText), columns: [], sort: [],
        });
        if (cancelled) {
          return;
        }
        setRows(result);
        setHasRun(true);
      } catch (error) {
        console.error('Report page error:', error);
        if (!cancelled) {
          setRows([]);
          setRunError(error?.message ?? 'حدث خطأ أثناء تنفيذ التقرير');
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };
    run();
    return () => {
      cancelled = true;
      setLoading(false);
    };
  }, [shouldExecute, ready, requestTime, reportName, paramsText, csrfFetch]);

  return { rows, hasRun, loading, runError, clearRunError: () => setRunError('') };
}
