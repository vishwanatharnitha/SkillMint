/* Earnings, transaction history and saved payment methods. All simulated. */
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ReceiptText } from 'lucide-react';
import { del, post } from '../lib/api';
import { accountLine, cx, rupees, when } from '../lib/format';
import { useAction, useLoad } from '../lib/hooks';
import { MethodForm, Receipt, WithdrawFlow, WithdrawalBadge } from '../components/Withdraw';
import { Badge, Button, Empty, Loaded, Modal, PageHead, Section } from '../components/ui';

export function Earnings() {
  const state = useLoad('/wallet');
  const [open, setOpen] = useState(false);
  const close = () => { setOpen(false); state.reload(); };
  return (
    <>
      <PageHead title="Earnings">All payments and withdrawals are simulated. No real money moves.</PageHead>
      <Loaded state={state} rows={1}>
        {(w) => (
          <>
            <dl className="card grid divide-line max-sm:divide-y sm:grid-cols-3 sm:divide-x">{[['Available balance', w.available], ['Pending earnings', w.pending], ['Total withdrawn', w.withdrawn]].map(([k, n]) => <div key={k} className="p-5 max-sm:flex max-sm:items-center max-sm:justify-between sm:p-6"><dt className="text-sm text-mute">{k}</dt><dd className="num text-2xl font-bold sm:mt-1 sm:text-3xl">{rupees(n)}</dd></div>)}</dl>
            <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3"><Button disabled={w.available <= 0} onClick={() => setOpen(true)}>Withdraw Money</Button><Link to="/earnings/history" className="link inline-flex min-h-6 items-center">Transaction History</Link></div>
            <Modal open={open} onClose={close} title="Withdraw money">{open && <WithdrawFlow wallet={w} onDone={close} />}</Modal>
          </>
        )}
      </Loaded>
    </>
  );
}

function ReceiptById({ id }) {
  const state = useLoad(`/wallet/withdrawals/${id}`);
  return <Loaded state={state} rows={1}>{(w) => <Receipt w={w} />}</Loaded>;
}
export function History() {
  const state = useLoad('/wallet/transactions');
  const [receipt, setReceipt] = useState(null);
  return (
    <>
      <PageHead title="Transaction History" action={<Button small variant="outline" to="/earnings">Back to Earnings</Button>}>Simulated earnings and withdrawals.</PageHead>
      <Loaded state={state} rows={2}>
        {(list) => (list.length ? (
          <ul className="card divide-y divide-line">
            {list.map((t) => {
              const out = t.kind === 'withdrawal';
              return (
                <li key={t.kind + t.id} className="flex flex-wrap items-center gap-x-5 gap-y-2 p-4 sm:px-5">
                  <span className="min-w-48 flex-1">{out ? <button type="button" onClick={() => setReceipt(t.id)} className="text-left font-semibold hover:underline">Withdrawal to {accountLine(t)}</button> : <Link to={`/applications/${t.application_id}`} className="font-semibold hover:underline">{t.title}</Link>}<span className="block break-words text-sm text-mute">{out ? t.reference : t.org_name}. {when(t.at)}</span></span>
                  {out ? <WithdrawalBadge status={t.status} /> : <Badge tone={t.status === 'received' ? 'win' : 'warn'}>{t.status === 'received' ? 'Received' : 'Pending'}</Badge>}
                  <span className={cx('num ml-auto text-right text-lg font-bold sm:w-24', t.status === 'refunded' && 'text-mute line-through')}>{t.status === 'refunded' ? '' : out ? '−' : '+'}{rupees(t.amount)}</span>
                </li>
              );
            })}
          </ul>
        ) : <Empty icon={ReceiptText} title="No transactions yet" action={<Button to="/gigs?first=1" variant="outline">See first opportunities</Button>}>Your first approved gig will show up here.</Empty>)}
      </Loaded>
      <Modal open={receipt !== null} onClose={() => setReceipt(null)} title="Receipt">{receipt !== null && <ReceiptById id={receipt} />}</Modal>
    </>
  );
}

/* In Privacy and settings. An employer sees the newest one while a payment is due. */
export function PaymentMethods() {
  const state = useLoad('/wallet/methods');
  const { busy, run } = useAction();
  const [open, setOpen] = useState(false);
  async function save(details) {
    const list = await run('save', () => post('/wallet/methods', details), 'Payment method saved.');
    if (list) { state.setData(list); setOpen(false); }
  }
  async function remove(id) {
    const list = await run(id, () => del(`/wallet/methods/${id}`), 'Payment method removed.');
    if (list) state.setData(list);
  }
  return (
    <Section title="Payment methods" hint="Practice details only. An employer sees the newest one, partly hidden, while a payment to you is due." action={<Button small variant="outline" onClick={() => setOpen(true)}>Add</Button>}>
      <Loaded state={state} rows={1}>{(list) => (list.length ? <ul className="card divide-y divide-line">{list.map((m) => <li key={m.id} className="flex items-center justify-between gap-4 p-4"><span className="min-w-0"><span className="block break-words font-semibold">{accountLine(m)}</span><span className="block break-words text-sm text-mute">{m.holder_name}</span></span><Button small variant="ghost" aria-label={`Remove ${accountLine(m)}`} busy={busy === m.id} onClick={() => remove(m.id)}>Remove</Button></li>)}</ul> : <p className="text-mute">No payment methods saved.</p>)}</Loaded>
      <Modal open={open} onClose={() => setOpen(false)} title="Add a payment method">{open && <MethodForm cta="Save method" busy={busy === 'save'} onSubmit={save} />}</Modal>
    </Section>
  );
}
