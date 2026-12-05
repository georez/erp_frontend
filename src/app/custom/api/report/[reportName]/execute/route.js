import { createHmac } from "node:crypto";
import { formatQueryProblems, transformFields, validateReportQuery, withLiteralLikeValues } from "@/utils/reportutils";
import { cookies } from "next/headers";
import { BACKEND_URL, browserHeaders } from "@/utils/backend";
import { backendLongPost } from "@/utils/backendLongPost";
import { errorMessageFromBody } from "@/utils/errorMessages";
import { formatQuery } from "react-querybuilder";

export async function POST(request, { params }) {

  const { reportName } = await params;
  // query: the query builder's filters (search params 2); reportParams: the report's own params (search
  // params 1). reportParams are only ever bound as values, so the backend checks them, not this route.
  // sort: the order the user chose, [{ column, direction }]; the backend only lets the report's output column names
  // into its SQL, so it checks the sort too.
  let requestBody;
  try {
    requestBody = await request.json();
  } catch {
    return Response.json({ success: false, message: 'طلب التقرير غير صحيح' }, { status: 400 });
  }
  if (requestBody === null || typeof requestBody !== 'object') {
    return Response.json({ success: false, message: 'طلب التقرير غير صحيح' }, { status: 400 });
  }
  const { query, reportParams = {}, sort = [] } = requestBody;
  if (reportParams === null || typeof reportParams !== 'object' || Array.isArray(reportParams)) {
    return Response.json({ success: false, message: 'معايير التقرير غير صحيحة' }, { status: 400 });
  }
  if (!Array.isArray(sort)) {
    return Response.json({ success: false, message: 'ترتيب التقرير غير صحيح' }, { status: 400 });
  }
  const cookieStore = await cookies();

  const cookieHeader = cookieStore
    .getAll()
    .map(({ name, value }) => `${name}=${value}`)
    .join('; ');

  let metadataResponse;
  try {
    metadataResponse = await fetch(
      `${BACKEND_URL}/api/report/${encodeURIComponent(reportName)}/metadata`,
      {
        headers: {
          Cookie: cookieHeader,
          ...browserHeaders(request.headers),
        },
        cache: 'no-store'
      }
    );
  } catch (error) {
    return backendUnreachable(error);
  }

  if (!metadataResponse.ok) {
    return backendError(metadataResponse);
  }

  // Only filterable columns can be filtered on; any other field is rejected by validateReportQuery
  const { columns } = await metadataResponse.json();
  const transformedFields = transformFields(columns.filter((column) => column.filterable));

  // Strict allow-list check of the whole query before any SQL is generated: formatQuery copies field
  // names, operators and combinators into the SQL as they are, and this route's signature makes the
  // backend trust the result (see validateReportQuery)
  const problems = validateReportQuery(query, transformedFields);
  if (problems.length > 0) {
    return Response.json({
      success: false,
      message: formatQueryProblems(problems),
      problems,
    }, { status: 400 });
  }

  // A %, _ or backslash typed into "contains" and the like is looked for as typed, not as a LIKE wildcard
  const {sql, params: sqlParams} = formatQuery(withLiteralLikeValues(query),
    { format: 'parameterized_named', fields: transformedFields });

  // Sign the exact body so the backend only runs SQL produced by this route
  const signingSecret = process.env.REPORT_SIGNING_SECRET;
  if (!signingSecret) {
    return Response.json({ success: false, message: 'Report signing is not configured' }, { status: 500 });
  }
  const body = JSON.stringify({ sql, params: sqlParams, reportParams, sort });
  const signature = createHmac('sha256', signingSecret)
    .update(`${reportName}\n${body}`)
    .digest('hex');

  // A report returns every row and may take minutes: waited for as long as Apache waits (backendLongPost)
  let response;
  try {
    response = await backendLongPost(
      `${BACKEND_URL}/internal/report/${encodeURIComponent(reportName)}/execute`,
      {
        'Content-Type': 'application/json',
        'X-Report-Signature': signature,
        Cookie: cookieHeader,
        ...browserHeaders(request.headers),
      },
      body
    );
  } catch (error) {
    return backendUnreachable(error);
  }

  if (!response.ok) {
    return backendError(response);
  }

  const reportBody = await response.json();

  return Response.json(reportBody);
}

// The backend couldn't be reached, or didn't answer in time: 502, with a message Report.jsx shows
function backendUnreachable(error) {
  console.warn('Report: the backend did not answer', error);
  return Response.json({ success: false, message: 'تعذّر الوصول إلى الخادم، حاول مرة أخرى' }, { status: 502 });
}

// Passes the backend's status through, with the message to show as `message` (what Report.jsx displays): the Arabic
// message for its errorCode, else its errorMessage (errorMessages.js)
async function backendError(response) {
  const errorBody = await response.json().catch(() => null);
  return Response.json({
    success: false,
    message: errorMessageFromBody(errorBody, `Report request failed (${response.status})`),
  }, { status: response.status });
}