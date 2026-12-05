'use client';

import { useConfirm } from '@/components/ui/ConfirmDialog';

/**
 * Deleting a serial on a document that receives or counts pieces (purchase invoice, opening balance, sales return,
 * stock count): the user says whether its row's quantity goes down by one too. A scan added a unit with its serial,
 * so undoing it takes both; a serial typed into a row's room added none, so it goes alone (the default: Enter).
 *
 * @param doc the form's useDocument
 * @returns (serial id, its row) => asks, then queues the delete; nothing when cancelled
 */
export function useDeleteReceivedSerial(doc) {
  const confirm = useConfirm();
  return async (serialId, row) => {
    const choice = await confirm({
      title: `حذف السيريال ${row?.serialNumber ?? ''}؟`,
      message: 'إذا كانت الوحدة قد أُضيفت بمسح السيريال فاختر إنقاص الكمية أيضاً. '
        + 'أما إذا كُتب السيريال يدوياً في كمية موجودة فاحذفه فقط.',
      confirmLabel: 'حذف السيريال فقط',
      color: 'error',
      otherLabel: 'حذف وإنقاص الكمية بواحد',
      otherColor: 'error',
    });
    if (!choice) {
      return;
    }
    const lowerQuantity = choice === 'other' ? '?lowerQuantity=true' : '';
    doc.sendToDraft(`/serials/${serialId}${lowerQuantity}`, 'DELETE');
  };
}
