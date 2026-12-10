'use client';

import useSWR, { useSWRConfig } from 'swr';
import { useContext, useEffect, useRef, useState } from 'react';
import { AuthContext } from '@/components/AuthProvider';
import { useConfirm } from '@/components/ui/ConfirmDialog';
import { useToast } from '@/components/ui/Toasts';
import { fetchJson } from '@/utils/fetchJson';
import { useUpdateOpenForms } from '@/utils/useUpdateSearchParams';
import { descriptionTooLong } from './entryChecks';
import { useRequestQueue } from './useRequestQueue';

/**
 * A document in a form window (stock adjustment, opening balance, purchase invoice or return, journal entry, payment).
 *
 * - New: the header is typed in. The first line's OK creates the draft with it; the window's URL then points to the
 *   draft. A document without lines (a payment) is created from its header alone (createFromHeader).
 * - Draft: the header can still be changed; a field is saved when it's left (saveHeader), a choice when it's made
 *   (changeHeader). Lines and actions are sent one request at a time (useRequestQueue); posting and deleting wait
 *   until every request is answered.
 * - Posted: nothing changes.
 *
 * Why a request was refused is shown as a toast (the window's title, and what was sent: a line's product), not in the
 * form: the user has typed on meanwhile, the entry row holding the next line.
 *
 * @param api         the document's backend path, e.g. "/api/purchase-invoices"
 * @param documentId  the document the window shows; none for a new one
 * @param page        the window's page, e.g. "/dashboard/purchase-invoice"
 * @param idParam     the URL parameter of the document's id, e.g. "invoiceId"
 * @param emptyHeader a new document's header
 * @param headerFrom  the header of a document the backend sent
 * @param headerBody  what the backend takes for a header
 * @param headerTooLong whether a header field is longer than the backend takes (shown in red); the description by
 *                    default
 */
export function useDocument({
  api, documentId, formId, formTitle, page, idParam, emptyHeader, headerFrom, headerBody,
  headerTooLong = descriptionTooLong,
}) {
  const { csrfFetch } = useContext(AuthContext);
  const confirm = useConfirm();
  const showToast = useToast();
  const updateOpenFormUrl = useUpdateOpenForms(formId);
  const { mutate: mutateCache } = useSWRConfig();
  /** Why something failed, as a toast: about is what was sent (a line's product), named before it. */
  const showError = (message, about = null) => showToast(formTitle, about ? `${about}: ${message}` : message);
  const requests = useRequestQueue(csrfFetch, showError);

  const urlOf = (id, path = '') => `${api}/${id}${path}`;
  const { data: document, error: loadError } = useSWR(
    documentId ? urlOf(documentId) : null, fetchJson, { revalidateOnFocus: false });
  const { draftIdRef, newDocumentRef } = useDraftId(documentId);
  const shown = useHeaderShown(documentId, document, emptyHeader, headerFrom);

  const isNew = !documentId;
  const isPosted = document?.status === 'POSTED';
  const isDraft = document != null && !isPosted;
  // Also while the document loads, so the entry row stays mounted (and focused) when a first line creates the draft
  const editable = !isPosted;

  // The header fields holding a date only partly typed (TextDateTimeField's onIncompleteChange)
  const [incompleteFields, setIncompleteFields] = useState([]);
  const setFieldIncomplete = (field, incomplete) => setIncompleteFields((previous) => {
    if (previous.includes(field) === incomplete) {
      return previous;
    }
    return incomplete ? [...previous, field] : previous.filter((other) => other !== field);
  });
  // What's shown can't be saved (a field too long, a date half typed): the draft keeps what it had, so it isn't
  // created or posted until it can (DocumentActions)
  const headerUnsaved = editable && (headerTooLong(shown.header) || incompleteFields.length > 0);

  const openInWindow = (id) => {
    const idPart = id == null ? '' : `&${idParam}=${encodeURIComponent(id)}`;
    updateOpenFormUrl(`${page}?formTitle=${encodeURIComponent(formTitle)}${idPart}`);
  };

  /**
   * The document a request queued now is for, read when it's sent: the window's draft now, or the one the new
   * document's first line creates (none until then). Taken when it's queued, so a request still waiting when the
   * window moves to another document (one whose number was typed, Back, Forward) goes to its own.
   */
  const targetNow = () => {
    const id = draftIdRef.current;
    const newDocument = newDocumentRef.current;
    return () => id ?? newDocument.id;
  };

  /** Whether the window still shows the document a request was for. */
  const stillShows = (id) => draftIdRef.current === id;

  /**
   * Sends a request to the document, shows what it answers with (and any warning it returned), or loads the document
   * again if it failed, showing it as it was meanwhile (mutate with the key alone: given undefined as the data, SWR
   * would empty the cache, and the form would show a new document).
   */
  const sendAndShow = async (id, path, method, body) => {
    const answered = await requests.send(urlOf(id, path), method, body);
    if (answered) {
      await mutateCache(urlOf(id), answered, { revalidate: false });
      if (answered.warning) {
        showToast(formTitle, answered.warning, 'warning');
      }
    } else {
      await mutateCache(urlOf(id));
    }
    return answered != null;
  };

  // --- the header ---

  /** A field typed: kept, and saved when the field is left (saveHeader). */
  const editHeader = (changes) => shown.setHeader((previous) => ({ ...previous, ...changes }));

  /**
   * Saves the header to the draft if it differs from what the draft has. A new document's first line saves it. Not
   * while a field is too long: the backend would refuse it, and the header read again would lose what was typed; the
   * field stays red until shortened, and leaving it then saves the rest too (a choice made meanwhile). Nor while a date
   * is half typed: the picker gives the form an empty date then, which would be saved as none.
   */
  const saveHeader = (next = shown.header) => {
    if (!isDraft || headerTooLong(next) || incompleteFields.length > 0
      || sameBody(headerBody(next), headerBody(headerFrom(document)))) {
      return;
    }
    const target = targetNow();
    requests.enqueue(async () => {
      const id = target();
      const saved = await sendAndShow(id, '', 'PUT', headerBody(next));
      if (!saved && stillShows(id)) {
        shown.readAgain();
      }
    });
  };

  /** A choice made (a combobox): kept and saved at once. */
  const changeHeader = (changes) => {
    const next = { ...shown.header, ...changes };
    shown.setHeader(next);
    saveHeader(next);
  };

  // --- lines and actions ---

  /**
   * Sends a line; about: what it's for (its product), named if it's refused. A new document's first line creates the
   * draft with the header first, and the window opens it.
   */
  const addLine = (line, about) => sendCreatingDraft('/lines', 'PUT', line, about);

  /**
   * Sends a request to the draft (POST "/whole-invoice"), a new document's draft created with the header first, as by
   * its first line; the window then opens it.
   */
  const sendCreatingDraft = (path, method, body, about) => {
    const target = targetNow();
    const newDocument = newDocumentRef.current;
    return requests.enqueue(async () => {
      let id = target();
      const createsTheDraft = id == null;
      if (createsTheDraft) {
        const created = await requests.send(api, 'POST', headerBody(shown.header));
        if (!created) {
          return false;
        }
        id = created.id;
        newDocument.id = id;
        // Unless the window has moved on to another document meanwhile: it isn't taken from there
        if (newDocumentRef.current === newDocument) {
          draftIdRef.current = id;
        }
      }
      const saved = await sendAndShow(id, path, method, body);
      if (createsTheDraft && stillShows(id)) {
        openInWindow(id);
      }
      return saved;
    }, about);
  };

  /** Creates the draft from the header, for a document without lines; the window opens it. True if it was created. */
  const createFromHeader = () => {
    const newDocument = newDocumentRef.current;
    return requests.enqueue(async () => {
      const created = await requests.send(api, 'POST', headerBody(shown.header));
      if (!created) {
        return false;
      }
      newDocument.id = created.id;
      await mutateCache(urlOf(created.id), created, { revalidate: false });
      if (newDocumentRef.current === newDocument) {
        draftIdRef.current = created.id;
        openInWindow(created.id);
      }
      return true;
    });
  };

  /** Sends a request to the draft (DELETE "/lines/3", POST "/post", PUT "/lines/3/batches" with a body...). */
  const sendToDraft = (path, method, body) => {
    const target = targetNow();
    return requests.enqueue(async () => {
      const id = target();
      // A new document whose first line wasn't created: nothing to send to
      return id != null && sendAndShow(id, path, method, body);
    });
  };

  /**
   * Loads the document again and shows it: what it was shown with may have changed since (another document took stock
   * or changed costs). Its fresh version, or undefined when it couldn't be loaded.
   */
  const reload = async () => {
    try {
      return await mutateCache(urlOf(draftIdRef.current));
    } catch {
      return undefined;
    }
  };

  /** Deletes the draft once the user confirms the question ("حذف مسودة ... رقم 4؟"); true if it was deleted. */
  const deleteDraft = async (question) => {
    if (!await confirm({ title: question, confirmLabel: 'حذف', color: 'error' })) {
      return false;
    }
    const target = targetNow();
    return requests.enqueue(async () => {
      const id = target();
      const deleted = (await requests.send(urlOf(id), 'DELETE')) != null;
      // True only while the window still shows it: the form then opens a new document in its place
      return deleted && stillShows(id);
    });
  };

  /**
   * Sends a request whose answer is another document (POST "/reverse" answers with the reversing entry), and opens
   * that one in the window; true if it was answered.
   */
  const sendAndOpenAnswer = (path, method, body) => {
    const target = targetNow();
    return requests.enqueue(async () => {
      const id = target();
      const answered = await requests.send(urlOf(id, path), method, body);
      if (!answered) {
        return false;
      }
      await mutateCache(urlOf(answered.id), answered, { revalidate: false });
      // The document sent from changed too (e.g. it's now reversed)
      await mutateCache(urlOf(id));
      if (stillShows(id)) {
        openDocument(answered.id);
      }
      return true;
    });
  };

  /** Another document in the window (e.g. one whose number was typed). */
  const openDocument = (id) => openInWindow(id);

  /** A new document in the window, its header empty. */
  const openNew = () => {
    draftIdRef.current = null;
    newDocumentRef.current = { id: null };
    shown.setHeader(emptyHeader);
    openInWindow(null);
  };

  return {
    // Where the document's endpoints are, e.g. '/api/sales-invoices' (DocumentActions offers what the user may)
    api,
    // The document as the backend has it (undefined for a new one), and why it couldn't be loaded
    document,
    loadError,
    isNew,
    isDraft,
    isPosted,
    editable,
    // The header shown, and changing it
    header: shown.header,
    editHeader,
    saveHeader,
    changeHeader,
    // (field, incomplete): a header date field's onIncompleteChange reports through it
    setFieldIncomplete,
    headerUnsaved,
    // The draft's requests, one at a time; pending: how many are still to be answered
    createFromHeader,
    addLine,
    sendCreatingDraft,
    sendToDraft,
    reload,
    sendAndOpenAnswer,
    deleteDraft,
    openDocument,
    openNew,
    pending: requests.pending,
    // Shows why something failed (a toast)
    showError,
  };
}

/**
 * draftIdRef: the window's document, or the draft a first line just created, before the window has moved on to it. It
 * follows the window's URL (Back to a new document: none).
 *
 * newDocumentRef: the new document being typed in the window, { id } once its first line created it. Lines queued
 * behind that first one go to the draft it created; a new document typed after the window moved elsewhere is
 * another one.
 */
function useDraftId(documentId) {
  const draftIdRef = useRef(documentId ?? null);
  const newDocumentRef = useRef({ id: null });
  useEffect(() => {
    const shownNow = documentId ?? null;
    // Not the draft the window just opened after creating it: another document (or a new one)
    if (shownNow !== draftIdRef.current) {
      draftIdRef.current = shownNow;
      newDocumentRef.current = { id: null };
    }
  }, [documentId]);
  return { draftIdRef, newDocumentRef };
}

/**
 * The header the form shows. It's read from a document once (by id and status); after that what's typed is the
 * truth, so the answer to a save can't overwrite a field being typed. readAgain() re-reads it, after a refused save.
 * It's read again when the document is posted, which may fill it in (a journal entry's date-time is set then), and
 * when the window's document changes (another one, Back, Forward), or emptied for a new one.
 */
function useHeaderShown(documentId, document, emptyHeader, headerFrom) {
  const [header, setHeader] = useState(emptyHeader);
  const [readFrom, setReadFrom] = useState(null);
  const [shownFor, setShownFor] = useState(documentId);
  // Set during render, not in an effect, so a stale header is never shown:
  // https://react.dev/learn/you-might-not-need-an-effect#adjusting-some-state-when-a-prop-changes
  if (documentId !== shownFor) {
    setShownFor(documentId);
    setReadFrom(null);
    if (!documentId) {
      setHeader(emptyHeader);
    }
  }
  const documentVersion = document ? `${document.id}/${document.status}` : null;
  if (document && documentVersion !== readFrom) {
    setReadFrom(documentVersion);
    setHeader(headerFrom(document));
  }
  return { header, setHeader, readAgain: () => setReadFrom(null) };
}

/** Whether two header bodies are the same values. */
const sameBody = (a, b) => JSON.stringify(a) === JSON.stringify(b);
