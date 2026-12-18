import { useEffect, useState } from 'react';
import api, { isStale } from '../services/api';
import { useLiveReload } from '../live';
import { useApp } from '../context';
import { money, STATUSES, statusLabel } from '../utils';
import { Empty, Pagination } from '../components/ui';
import CustomerContact from '../components/CustomerContact';
import { WarningAlert } from '../notifications/alerts';
import { RowCheck, SelectAll, SelectionBar, eachSelected, useRowSelection } from '../components/selection';

export default function Delivery() {
  const { tx, allowed, fail, notify } = useApp();
  const [rows, setRows] = useState([]);
  const [carriers, setCarriers] = useState([]);
  const [byCarrier, setByCarrier] = useState([]);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [status, setStatus] = useState('');

  const load = () => {
    api.get('/delivery/board', { params: { page, status } }).then((res) => {
      setRows(res.data.items); setPages(res.data.pages); setTotal(res.data.total || 0); setByCarrier(res.data.byCarrier || []);
    }).catch(fail);
  };
  useEffect(() => { api.get('/shipping-companies').then((res) => setCarriers(res.data.items)).catch(fail); }, []);
  useEffect(() => { load(); }, [page, status]);
  useLiveReload(['orders'], load);

  const patch = async (row, changes) => {
    try {
      await api.put(`/orders/${row._id}`, { ...changes, expectedVersion: row.__v });
      if (changes.status === 'Livrée') {
        notify.success({
          title: tx('Livraison terminée', 'اكتمل التسليم'),
          message: tx(`${row.orderNumber} est livrée.`, `تم تسليم ${row.orderNumber}.`)
        });
      } else if (changes.amountCollected != null && Number(changes.amountCollected) >= Number(row.totalAmount || 0) && Number(row.totalAmount) > 0) {
        notify.success({
          title: tx('Paiement reçu', 'تم استلام الدفع'),
          message: tx(`${row.orderNumber} est soldée.`, `تم تحصيل ${row.orderNumber}.`)
        });
      } else {
        notify.info({
          title: tx('Livraison mise à jour', 'تم تحديث التوصيل'),
          message: tx('Le statut ou le suivi a été enregistré.', 'تم حفظ الحالة أو التتبع.')
        });
      }
      load();
    } catch (error) {
      const message = error.response?.data?.message || '';
      if (isStale(error)) {
        notify.warning({ title: tx('Modifié ailleurs', 'تم التعديل من جهاز آخر'), message });
        load();
      } else if (/stock/i.test(message)) notify.error({ title: tx('Stock insuffisant', 'المخزون غير كافٍ'), message });
      else fail(error);
    }
  };

  const delayed = rows.filter((row) => row.status === 'Expédiée' && row.orderDate && Date.now() - new Date(row.orderDate).getTime() > 3 * 86400000);
  const selection = useRowSelection(rows);
  const [bulkStatus, setBulkStatus] = useState('Livrée');
  const selectEveryDelivery = async () => {
    const ids = [];
    let pageNo = 1;
    let pageCount = 1;
    try {
      do {
        const res = await api.get('/delivery/board', { params: { page: pageNo, status, limit: 200 } });
        ids.push(...(res.data.items || []).map((item) => item._id));
        pageCount = res.data.pages || 1;
        pageNo += 1;
      } while (pageNo <= pageCount);
      selection.setSelected([...new Set(ids)]);
    } catch (error) { fail(error); }
  };
  const updateSelected = async () => {
    const errors = await eachSelected(selection.selected, (id) => api.put(`/orders/${id}`, { status: bulkStatus }));
    if (errors.length) notify.warning({ title: tx('Mise à jour partielle', 'تحديث جزئي'), message: errors[0] });
    else notify.success({ title: tx('Livraisons mises à jour', 'تم تحديث التوصيل'), message: tx(`${selection.selected.length} colis mis à jour.`, `تم تحديث ${selection.selected.length} طرود.`) });
    selection.setSelected([]);
    load();
  };

  return (
    <div className="grid gap-4">
      <h1 className="text-2xl font-extrabold">{tx('Livraison', 'التوصيل')}</h1>
      {delayed.length > 0 && (
        <WarningAlert
          title={tx('Livraison en retard', 'توصيل متأخر')}
          message={delayed.map((row) => row.orderNumber).join(' · ')}
        />
      )}
      <div className="grid gap-3 md:grid-cols-3">
        {byCarrier.slice(0, 3).map((item) => <article key={item.name} className="card p-4"><div className="text-sm" style={{ color: 'var(--muted)' }}>{item.name || '—'}</div><div className="text-2xl font-extrabold">{item.orders}</div></article>)}
      </div>
      <select className="select max-w-xs" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
        <option value="">{tx('Préparation, expédition, livraison, retour', 'التحضير والشحن والتسليم والإرجاع')}</option>
        {STATUSES.map((item) => <option key={item} value={item}>{statusLabel(item, tx)}</option>)}
      </select>
      <SelectionBar count={selection.selected.length} label={tx('sélectionnés', 'محددة')}>
        {selection.allSelected && total > selection.selected.length && (
          <button className="btn btn-ghost" type="button" onClick={selectEveryDelivery}>{tx(`Sélectionner les ${total} colis`, `تحديد كل الطرود (${total})`)}</button>
        )}
        {allowed('delivery', 'edit') && <>
          <select className="select max-w-xs" value={bulkStatus} onChange={(event) => setBulkStatus(event.target.value)}>
            {STATUSES.map((item) => <option key={item} value={item}>{statusLabel(item, tx)}</option>)}
          </select>
          <button className="btn btn-primary" type="button" onClick={updateSelected}>{tx('Mettre à jour', 'تحديث')}</button>
        </>}
      </SelectionBar>
      <div className="card table-wrap">
        <table className="data"><thead><tr>
          <th><SelectAll boxRef={selection.allBox} checked={selection.allSelected} onChange={selection.toggleAll} label={tx('Tout sélectionner', 'تحديد الكل')} /></th>
          <th>N°</th><th>{tx('Client', 'الزبون')}</th><th>{tx('Ville', 'المدينة')}</th><th>{tx('Montant', 'المبلغ')}</th><th>{tx('Société', 'الشركة')}</th><th>{tx('Suivi', 'التتبع')}</th><th>{tx('Statut', 'الحالة')}</th><th>{tx('Encaissé', 'المحصّل')}</th>
        </tr></thead>
          <tbody>{rows.map((row) => <tr key={row._id}>
            <td><RowCheck checked={selection.selected.includes(row._id)} onChange={(checked) => selection.toggleOne(row._id, checked)} label={row.orderNumber} /></td>
            <td className="font-bold">{row.orderNumber}</td>
            <td>
              <div className="font-semibold">{row.customerName}</div>
              <CustomerContact customer={{
                name: row.customerName,
                phone: row.customerPhone,
                orderNumber: row.orderNumber,
                productName: row.productName,
                quantity: row.quantity,
                totalAmount: row.totalAmount,
                cityName: row.cityName,
                address: row.address,
                status: row.status,
                trackingNumber: row.trackingNumber
              }} />
            </td>
            <td>{row.cityName}<div className="text-xs">{row.address}</div></td>
            <td>{money(row.totalAmount)}<div className="text-xs">{money(row.shippingCost)}</div></td>
            <td>{allowed('delivery', 'edit') ? <select className="select" value={row.shippingCompany || ''} onChange={(e) => patch(row, { shippingCompany: e.target.value || null })}><option value="" />{carriers.map((item) => <option key={item._id} value={item._id}>{item.name}</option>)}</select> : row.shippingCompanyName}</td>
            <td>{allowed('delivery', 'edit') ? <input className="field" defaultValue={row.trackingNumber} onBlur={(e) => e.target.value !== row.trackingNumber && patch(row, { trackingNumber: e.target.value })} /> : row.trackingNumber}</td>
            <td>{allowed('delivery', 'edit') ? <select className="select" value={row.status} onChange={(e) => patch(row, { status: e.target.value })}>{STATUSES.map((item) => <option key={item} value={item}>{statusLabel(item, tx)}</option>)}</select> : statusLabel(row.status, tx)}</td>
            <td>{allowed('delivery', 'edit') ? <input className="field" type="number" defaultValue={row.amountCollected} onBlur={(e) => patch(row, { amountCollected: Number(e.target.value) })} /> : money(row.amountCollected)}</td>
          </tr>)}</tbody>
        </table>
        {!rows.length && <Empty text={tx('Aucun colis.', 'لا توجد طرود.')} />}
        <Pagination page={page} pages={pages} onPage={setPage} />
      </div>
    </div>
  );
}
