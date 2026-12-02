'use client';

import DeleteIcon from '@mui/icons-material/Delete';
import { Box, IconButton } from '@mui/material';
import { useMemo, useRef, useState } from 'react';
import { arrangedOrder } from '@/utils/columnOrder';
import { AgGridProvider, AgGridReact } from 'ag-grid-react';
import { AllCommunityModule } from 'ag-grid-community';
import { formatExpiry } from '@/utils/expiryDates';
import { formatAmount, NUMBER_CELL } from './amounts';

const modules = [AllCommunityModule];

/** A text column (the product's name, a batch number). */
export const textColumn = (field, headerName, { flex = 1, minWidth = 110 } = {}) => ({
  field, headerName, flex, minWidth,
});

/** A column of amounts (decimal text), formatted. */
export const amountColumn = (field, headerName, minWidth = 90) => ({
  field, headerName, flex: 1, minWidth, valueFormatter: ({ value }) => formatAmount(value), cellStyle: NUMBER_CELL,
});

/** The expiry date column (dd/mm/yyyy). */
export const expiryColumn = (field = 'expiryDate') => ({
  field, headerName: 'الصلاحية', flex: 1, minWidth: 105, cellStyle: NUMBER_CELL,
  valueFormatter: ({ value }) => formatExpiry(value),
});

/**
 * The column of each row's delete button (none on a pinned total row); no column when the rows can't change (a posted
 * document's). A delete is queued like a line's OK, so the button stays on.
 *
 * @param nameOf what the button deletes, for its label: the row's product by default
 */
export const deleteColumn = (readOnly, onDelete, nameOf = (row) => row.productName, canDelete = () => true) => {
  if (readOnly) {
    return [];
  }
  return [{
    headerName: '', colId: 'delete', width: 56, resizable: false,
    cellRenderer: ({ data, node }) => {
      if (node.rowPinned || !canDelete(data)) {
        return null;
      }
      return <IconButton size="small" aria-label={`حذف ${nameOf(data)}`} onClick={() => onDelete(data)}>
        <DeleteIcon fontSize="small" />
      </IconButton>;
    },
  }];
};

/**
 * A column's width or flex as only its size at the start. The forms build their columns again on every render, and a
 * width or flex given again would undo a column the user resized.
 */
const startingSize = ({ width, flex, ...column }) => ({
  ...column,
  ...(width != null && { initialWidth: width }),
  ...(flex != null && { initialFlex: flex }),
});

/**
 * A grid of the document's rows; a click on a row (not on its buttons or links) edits it in the entry row, unless
 * they're read only (a posted document's). A click on a cell its column lets be edited in place (colDef.editable)
 * edits that cell instead: Enter or leaving it saves, Escape cancels. Columns the user moved or resized stay so while
 * the rows change, and when the grid is made again (a new no-rows text).
 *
 * @param rowStyleOf (row) => a row's own style (e.g. greyed), or nothing
 * @param onFocusRow (row) => the focus moved to one of the row's cells (a click, the arrow keys): e.g. for side
 *                   panels showing its product
 */
export function LinesGrid({
  rows, columnDefs, pinnedBottomRowData, readOnly, onEdit, emptyText, minHeight = 160, flex = 1, rowStyleOf,
  onFocusRow,
}) {
  // The order the user moved the columns into (none until they move one): the columns are given to the grid in it, a
  // column added since (a later phase's) next to the one it follows in the form's order (utils/columnOrder)
  const [userOrder, setUserOrder] = useState(null);
  const columns = useMemo(() => {
    const byId = new Map(columnDefs.map((column) => [column.colId ?? column.field, startingSize(column)]));
    return arrangedOrder([...byId.keys()], userOrder).map((id) => byId.get(id));
  }, [columnDefs, userOrder]);
  // The columns' widths as the user last left them, for a grid made again (its order comes with the columns)
  const columnState = useRef(null);
  const keepOrder = ({ api, finished }) => {
    if (finished) {
      setUserOrder(api.getColumnState().map((column) => column.colId));
      columnState.current = api.getColumnState();
    }
  };
  const keepWidths = ({ api, finished }) => {
    if (finished) {
      columnState.current = api.getColumnState();
    }
  };
  const restoreWidths = ({ api }) => {
    if (columnState.current) {
      api.applyColumnState({ state: columnState.current, applyOrder: false });
    }
  };

  const handleCellFocused = ({ api, rowIndex, rowPinned }) => {
    const row = rowIndex == null || rowPinned ? null : api.getDisplayedRowAtIndex(rowIndex);
    if (row?.data) {
      onFocusRow?.(row.data);
    }
  };

  const handleCellClicked = ({ data, node, column, event }) => {
    const clickedAControl = event?.target?.closest?.('button, a');
    if (!readOnly && !node.rowPinned && !clickedAControl && !column.isCellEditable(node)) {
      onEdit(data);
    }
  };
  return <Box sx={{ flex, minHeight }}>
    <AgGridProvider modules={modules}>
      {/* The no-rows template is read once, when the grid is created: a new text (e.g. once the document is posted)
          needs a new grid */}
      <AgGridReact
        key={emptyText}
        rowData={rows}
        columnDefs={columns}
        onColumnMoved={keepOrder}
        onColumnResized={keepWidths}
        onGridReady={restoreWidths}
        pinnedBottomRowData={pinnedBottomRowData}
        getRowId={({ data }) => String(data.id)}
        onCellClicked={handleCellClicked}
        onCellFocused={handleCellFocused}
        stopEditingWhenCellsLoseFocus
        tooltipShowDelay={300}
        // A cell is redrawn only when its own value changes: one coloured by another field (a unit price under its
        // cost) is redrawn with the rest of its row
        onRowDataUpdated={({ api }) => api.refreshCells({ force: true })}
        rowStyle={readOnly ? undefined : { cursor: 'pointer' }}
        getRowStyle={rowStyleOf ? ({ data, node }) => (node.rowPinned ? undefined : rowStyleOf(data)) : undefined}
        defaultColDef={{ sortable: false, resizable: true, wrapHeaderText: true, autoHeaderHeight: true }}
        enableRtl
        enableCellTextSelection
        ensureDomOrder
        overlayNoRowsTemplate={`<span>${emptyText}</span>`}
      />
    </AgGridProvider>
  </Box>;
}
