'use client';

import { Alert, Box, Table, TableBody, TableCell, TableHead, TableRow, Typography } from '@mui/material';
import useSWR from 'swr';
import FloatingPanel from '@/components/dashboard/FloatingPanel';
import { fetchJson } from '@/utils/fetchJson';
import {
  discountRows, latestSaleText, panelTitle, productRows, stockRows, supplierPart,
} from '@/utils/productDetails';

/*
 * A floating panel of what's known of a product while buying it (GET /api/purchase-invoices/product-details): its own
 * details and manufacturer, what the invoice's supplier calls it and its price there, its highest and latest purchase
 * discounts, its stock and levels in all warehouses and in the invoice's, its cost there and its latest sale there.
 * Compact: the supplier's part and the product's side by side at the top (the supplier's on the right), then the
 * tables, then the latest sale in a line. It follows the product the page last pointed at: the entry row's, or the
 * grid row the focus moved to. Dragged by its title bar: the product's name and our public price. The supplier's
 * public price is light green when it's ours, light red when it isn't; the cost discount in the invoice's warehouse
 * is light blue, so it stands out (a colour that says neither good nor bad).
 */

// Where the panel is first shown in its window: under the header and the entry row (clear of its OK), over the grid's
// far end
const DEFAULT_BOX = { x: 16, y: 190, width: 560, height: 420 };

/** The details' query: none without a product, or while the panel is hidden. */
function detailsUrl(productId, supplierId, warehouseId, visible) {
  if (!visible || productId == null) {
    return null;
  }
  const params = new URLSearchParams({ productId });
  if (supplierId != null) {
    params.set('supplierId', supplierId);
  }
  if (warehouseId != null) {
    params.set('warehouseId', warehouseId);
  }
  return `/api/purchase-invoices/product-details?${params}`;
}

/**
 * A value isolated from the text around it, in the direction of its first letter: a number, date or code (no letter,
 * or a Latin one) left to right, so "21.5 %" and "-2" keep their order; a name or a sentence in Arabic right to left.
 */
function Value({ children }) {
  return <bdi dir="auto">{children}</bdi>;
}

// Low rows, to fit the most in the least room, in the tables' usual text size; black lines between them
const CELL = { py: 0.125, px: 0.75, borderBottom: 1, borderColor: 'common.black' };
const LABEL_CELL = { ...CELL, color: 'text.secondary', whiteSpace: 'nowrap', width: '1%' };
const VALUE_CELL = { ...CELL, fontWeight: 600 };

// The supplier's public price against ours (utils/productDetails.supplierPriceComparison), and the warehouse's cost
// discount: light shades (Material's 100), the dark text readable on them
const PRICE_COLORS = { SAME: '#c8e6c9', DIFFERENT: '#ffcdd2' };
const COST_COLOR = '#bbdefb';

/**
 * One of the panel's parts in a box of its own, under its title in bold. The box's border closes its last row (that
 * row's own line is dropped).
 */
function Section({ title, children }) {
  return <Box sx={{
    border: 1, borderColor: 'common.black', borderRadius: 1, overflow: 'hidden', minWidth: 0,
    '& tbody tr:last-of-type td': { borderBottom: 0 },
  }}>
    <Typography variant="subtitle2" sx={{ px: 0.75, pt: 0.5, fontWeight: 700 }}>{title}</Typography>
    {children}
  </Box>;
}

function PanelMessage({ children }) {
  return <Typography variant="body2" color="text.secondary" sx={{ px: 0.75, py: 0.25 }}>
    {children}
  </Typography>;
}

/** [label, text, comparison?] rows, label first; a comparison colours its text's cell (PRICE_COLORS). */
function LabelledRows({ rows }) {
  return <Table size="small">
    <TableBody>
      {rows.map(([label, text, comparison]) => <TableRow key={label}>
        <TableCell sx={LABEL_CELL}>{label}</TableCell>
        <TableCell sx={{ ...VALUE_CELL, backgroundColor: PRICE_COLORS[comparison] }}><Value>{text}</Value></TableCell>
      </TableRow>)}
    </TableBody>
  </Table>;
}

/**
 * A table of rows (objects) under its columns ({ key, label, hint? }: the hint shown on hovering the header), each
 * row's label first.
 *
 * @param colorOf (row, key) => a cell's background, or nothing
 */
function GridTable({ columns, rows, colorOf = () => undefined }) {
  return <Table size="small">
    <TableHead>
      <TableRow>
        <TableCell sx={CELL} />
        {columns.map((column) => <TableCell key={column.key} sx={{ ...CELL, whiteSpace: 'nowrap' }}
          title={column.hint}>
          {column.label}
        </TableCell>)}
      </TableRow>
    </TableHead>
    <TableBody>
      {rows.map((row) => <TableRow key={row.label}>
        <TableCell sx={LABEL_CELL}>{row.label}</TableCell>
        {columns.map((column) => <TableCell key={column.key}
          sx={{ ...VALUE_CELL, whiteSpace: 'nowrap', backgroundColor: colorOf(row, column.key) }}>
          <Value>{row[column.key]}</Value>
        </TableCell>)}
      </TableRow>)}
    </TableBody>
  </Table>;
}

const DISCOUNT_COLUMNS = [
  { key: 'discount', label: 'الخصم' },
  { key: 'date', label: 'التاريخ' },
  { key: 'supplier', label: 'المورد' },
  { key: 'quantity', label: 'الكمية' },
];

// What free stock is (the backend's FreeStock)
const FREE_STOCK_HINT = 'الكمية من التشغيلات غير منتهية الصلاحية وغير المسحوبة بمنشور، ناقص ما تحجزه فواتير المبيعات غير المرحَّلة';

const STOCK_COLUMNS = [
  { key: 'onHand', label: 'الرصيد' },
  { key: 'free', label: 'المتاح', hint: FREE_STOCK_HINT },
  { key: 'min', label: 'الحد الأدنى' },
  { key: 'max', label: 'الحد الأقصى' },
  { key: 'cost', label: 'خصم التكلفة بدون ضريبة' },
];

/** The supplier's part and the product's, side by side: the first child on the right (the panel is right to left). */
function TopParts({ details, hasSupplier }) {
  const supplier = supplierPart(details, hasSupplier);
  return <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 0.75 }}>
    <Section title={supplier.title ?? 'عند المورد'}>
      {supplier.rows ? <LabelledRows rows={supplier.rows} /> : <PanelMessage>{supplier.message}</PanelMessage>}
    </Section>
    <Section title="الصنف">
      <LabelledRows rows={productRows(details)} />
    </Section>
  </Box>;
}

function Details({ details, hasSupplier }) {
  return <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.75, p: 0.75 }}>
    <TopParts details={details} hasSupplier={hasSupplier} />
    <Section title="خصومات الشراء (الكمية شاملة البونص)">
      <GridTable columns={DISCOUNT_COLUMNS} rows={discountRows(details)} />
    </Section>
    <Section title="الرصيد (المتاح: غير منتهي الصلاحية وغير مسحوب بمنشور وغير محجوز)">
      <GridTable columns={STOCK_COLUMNS} rows={stockRows(details)}
        colorOf={(row, key) => (row.isWarehouse && key === 'cost' ? COST_COLOR : undefined)} />
    </Section>
    <Section title="آخر بيع من المخزن (صافي بعد المرتجع)">
      <Typography variant="body2" sx={{ px: 0.75, pb: 0.5, fontWeight: 600 }}>
        <Value>{latestSaleText(details)}</Value>
      </Typography>
    </Section>
  </Box>;
}

/**
 * @param productId   the product the page last pointed at; the panel is shown only while there is one
 * @param supplierId, warehouseId the invoice's (none while it has none)
 * @param shown       whether the user has the panel on (the form's toggle)
 * @param onHide      the panel's close button: turns the toggle off
 */
export function ProductDetailsPanel({ productId, supplierId, warehouseId, shown, onHide }) {
  const visible = shown && productId != null;
  // The last product's details stay while the next one's load: no flicker when moving down the grid
  const { data: details, error } = useSWR(detailsUrl(productId, supplierId, warehouseId, visible), fetchJson,
    { keepPreviousData: true });

  const content = () => {
    if (error) {
      return <Alert severity="error" sx={{ m: 1 }}>{error.message}</Alert>;
    }
    if (!details) {
      return <PanelMessage>جارٍ التحميل…</PanelMessage>;
    }
    return <Details details={details} hasSupplier={supplierId != null} />;
  };

  return <FloatingPanel title={details ? panelTitle(details) : ''} defaultBox={DEFAULT_BOX} visible={visible}
    onClose={onHide}>
    {visible && content()}
  </FloatingPanel>;
}
