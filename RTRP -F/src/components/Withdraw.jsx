/* Simulated withdrawals: the four-step form, saved payment methods and the receipt. */
import { useEffect, useState } from 'react';
import { api, post } from '../lib/api';
import { accountLine, cx, rupees, when } from '../lib/format';
import { useLoad } from '../lib/hooks';
import { Badge, Button, Choice, Input, Loaded, Notice } from './ui';

const STATUS = { requested: ['neutral', 'Requested'], processing: ['warn', 'Processing'], successful: ['win', 'Successful'], failed: ['risk', 'Failed'], refunded: ['neutral', 'Refunded'] };
const DONE = ['successful', 'refunded'];
const WAY = { bank: 'Bank Transfer', upi: 'UPI Transfer' };
export const WithdrawalBadge = ({ status }) => <Badge tone={STATUS[status][0]}>{STATUS[status][1]}</Badge>;
const Rows = ({ rows }) => <dl className="divide-y divide-line border-y border-line">{rows.map(([k, val]) => <div key={k} className="flex justify-between gap-6 py-2.5"><dt className="shrink-0 text-mute">{k}</dt><dd className="num min-w-0 break-words text-right font-semibold">{val}</dd></div>)}</dl>;
const Problem = ({ text }) => text && <p role="alert" className="text-sm font-semibold text-risk">{text}</p>;

/* Full numbers stay in this form. Only the ending leaves the browser. */
export function MethodForm({ onSubmit, cta, busy, back }) {
  const [f, setF] = useState({ method: 'bank', holder: '', bank: '', number: '', again: '', ifsc: '', upi: '' });
  const [problem, setProblem] = useState(null);
  const set = (k) => (val) => { setProblem(null); setF({ ...f, [k]: val }); };
  const bank = f.method === 'bank';
  function check() {
    if (f.holder.trim().length < 2) return 'Enter the account holder name.';
    if (!bank) return /^[A-Za-z0-9._-]{2,60}@[A-Za-z]{2,40}$/.test(f.upi.trim()) ? null : 'Enter a UPI ID such as student@demobank.';
    if (f.bank.trim().length < 2) return 'Enter the bank name.';
    if (!/^\d{9,18}$/.test(f.number)) return 'The account number needs 9 to 18 digits.';
    if (f.number !== f.again) return 'The account numbers do not match.';
    return /^[A-Z]{4}0[A-Z0-9]{6}$/.test(f.ifsc.trim().toUpperCase()) ? null : 'Enter an 11-character IFSC code such as DEMO0000001.';
  }
  function submit(e) {
    e.preventDefault();
    const wrong = check();
    setProblem(wrong);
    if (wrong) return;
    const [name, handle] = f.upi.trim().split('@');
    onSubmit(bank ? { method: 'bank', holderName: f.holder.trim(), provider: f.bank.trim(), ending: f.number.slice(-4) }
      : { method: 'upi', holderName: f.holder.trim(), provider: handle, ending: name.slice(-Math.min(4, Math.ceil(name.length / 2))) });
  }
  const field = (k, label, rest) => <Input label={label} autoComplete="off" value={f[k]} onValue={set(k)} {...rest} />;
  return (
    <form noValidate autoComplete="off" onSubmit={submit} className="space-y-4">
      <Choice label="Payment method" options={[['bank', 'Bank Transfer'], ['upi', 'UPI Transfer']]} value={f.method} onChange={set('method')} />
      <Notice tone="warn" title="Simulation: use made-up details">Do not enter real banking information. We save only the names and the last 4 characters.</Notice>
      {field('holder', 'Account holder name', { maxLength: 80 })}
      {bank ? (
        <>
          {field('bank', 'Bank name', { maxLength: 60, placeholder: 'Demo Bank' })}
          <div className="grid gap-4 sm:grid-cols-2">{field('number', 'Account number', { inputMode: 'numeric', maxLength: 18, placeholder: '000012345678' })}{field('again', 'Confirm account number', { inputMode: 'numeric', maxLength: 18 })}</div>
          {field('ifsc', 'IFSC code', { maxLength: 11, placeholder: 'DEMO0000001' })}
        </>
      ) : field('upi', 'UPI ID', { maxLength: 100, placeholder: 'student@demobank' })}
      <Problem text={problem} />
      <div className={cx('flex', back ? 'justify-between' : 'justify-end')}>{back && <Button variant="ghost" onClick={back}>Back</Button>}<Button type="submit" busy={busy}>{cta}</Button></div>
    </form>
  );
}

export function Receipt({ w }) {
  return (
    <div className="space-y-4">
      <Rows rows={[
        ['Reference', w.reference], ['Status', <WithdrawalBadge key="s" status={w.status} />], ['Withdrawal amount', rupees(w.amount)], ['Simulated fee', w.fee ? rupees(w.fee) : 'None'], ['Amount received', rupees(w.status === 'successful' ? w.receives : 0)],
        ['Method', WAY[w.method]], ['Account', accountLine(w)], ['Account holder', w.holder_name], ...w.events.map((e) => [`${STATUS[e.status][1]} at`, when(e.created_at)]),
      ]} />
      <p className="text-sm text-mute">Simulated withdrawal. No real money moved, and this is not proof of payment.</p>
    </div>
  );
}

function Amount({ available, value, onNext }) {
  const [amount, setAmount] = useState(value);
  const [problem, setProblem] = useState(null);
  function submit(e) {
    e.preventDefault();
    const n = Number(amount);
    let wrong = null;
    if (!String(amount).trim() || Number.isNaN(n)) wrong = 'Enter an amount.';
    else if (n <= 0) wrong = 'Enter an amount above ₹0.';
    else if (!Number.isInteger(n)) wrong = 'Enter whole rupees only.';
    else if (n > available) wrong = `You can withdraw up to ${rupees(available)}.`;
    setProblem(wrong);
    if (!wrong) onNext(n);
  }
  return (
    <form noValidate onSubmit={submit} className="space-y-4">
      <p className="text-mute">Available balance <span className="num block text-2xl font-bold text-ink">{rupees(available)}</span></p>
      <Input label="Withdrawal amount (₹)" type="number" inputMode="numeric" min="1" step="1" value={amount} onValue={(x) => { setProblem(null); setAmount(x); }} />
      <Problem text={problem} />
      <div className="flex justify-between gap-3"><Button variant="outline" onClick={() => { setProblem(null); setAmount(available); }}>Withdraw All</Button><Button type="submit">Continue</Button></div>
    </form>
  );
}

function Method({ saved, onNext, back }) {
  const [picked, setPicked] = useState(saved[0]?.id || 'new');
  if (picked === 'new') return <MethodForm cta="Continue" back={saved.length ? () => setPicked(saved[0].id) : back} onSubmit={(details) => onNext({ details, view: { method: details.method, provider: details.provider, ending: details.ending, holder_name: details.holderName } })} />;
  return (
    <div className="space-y-4">
      <fieldset className="space-y-2">
        <legend className="mb-2 font-semibold">Saved practice methods</legend>
        {saved.map((m) => <label key={m.id} className={cx('flex cursor-pointer gap-3 rounded-lg border p-3', picked === m.id ? 'border-brand' : 'border-line')}><input type="radio" name="method" className="mt-1 size-4 accent-brand" checked={picked === m.id} onChange={() => setPicked(m.id)} /><span className="min-w-0"><span className="block break-words font-semibold">{accountLine(m)}</span><span className="block break-words text-sm text-mute">{WAY[m.method]}, {m.holder_name}</span></span></label>)}
      </fieldset>
      <Button small variant="ghost" onClick={() => setPicked('new')}>Use a different method</Button>
      <div className="flex justify-between"><Button variant="ghost" onClick={back}>Back</Button><Button onClick={() => onNext({ methodId: picked, view: saved.find((m) => m.id === picked) })}>Continue</Button></div>
    </div>
  );
}

/* Follows a withdrawal until it settles. */
function Status({ first, onDone }) {
  const [w, setW] = useState(first);
  const [receipt, setReceipt] = useState(false);
  const settled = DONE.includes(w.status);
  useEffect(() => {
    if (settled) return undefined;
    let live = true;
    const t = setInterval(() => api(`/wallet/withdrawals/${first.id}`).then((x) => live && setW(x), () => {}), 1200);
    return () => { live = false; clearInterval(t); };
  }, [first.id, settled]);
  const text = { requested: 'Your request was received.', processing: 'Your transfer is being processed.', successful: 'Your withdrawal is complete.', failed: 'The transfer failed. Your money is being returned.', refunded: 'The transfer failed and the money is back in your balance.' }[w.status];
  return (
    <div className="space-y-5">
      <div aria-live="polite" className="text-center"><p className="num text-3xl font-bold">{rupees(w.amount)}</p><div className="mt-2"><WithdrawalBadge status={w.status} /></div><p className="mt-2 text-soft">{text}</p></div>
      {receipt ? <Receipt w={w} /> : <><Rows rows={[['Reference', w.reference], ['Date and time', when(w.created_at)], ['Payment method', accountLine(w)]]} /><p className="text-sm text-mute">Simulated withdrawal. No real money moved.</p></>}
      <div className={cx('flex', receipt ? 'justify-end' : 'justify-between')}>{!receipt && <Button variant="outline" onClick={() => setReceipt(true)}>View Receipt</Button>}<Button onClick={onDone}>Done</Button></div>
    </div>
  );
}

const STEPS = ['Amount', 'Method', 'Review', 'Status'];
export function WithdrawFlow({ wallet, onDone }) {
  const methods = useLoad('/wallet/methods');
  const [step, setStep] = useState(0);
  const [amount, setAmount] = useState('');
  const [to, setTo] = useState(null);
  const [sent, setSent] = useState(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState(null);
  // One key per withdrawal: sending it again returns the same one instead of a second.
  const [requestKey] = useState(() => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join(''));
  async function confirm() {
    setBusy(true);
    setProblem(null);
    try {
      setSent(await post('/wallet/withdrawals', { amount, requestKey, ...(to.methodId ? { methodId: to.methodId } : { details: to.details }) }));
      setStep(3);
    } catch (e) { setProblem(e.message); } finally { setBusy(false); }
  }
  return (
    <div>
      <ol className="mb-6 flex gap-2 text-sm font-semibold">{STEPS.map((t, i) => <li key={t} aria-current={i === step ? 'step' : undefined} className={cx('flex-1 border-t-2 pt-1.5', i <= step ? 'border-brand text-brand-dark' : 'border-line text-mute')}>{t}</li>)}</ol>
      {step === 0 && <Amount available={wallet.available} value={amount} onNext={(n) => { setAmount(n); setStep(1); }} />}
      {step === 1 && <Loaded state={methods} rows={1}>{(saved) => <Method saved={saved} back={() => setStep(0)} onNext={(x) => { setTo(x); setProblem(null); setStep(2); }} />}</Loaded>}
      {step === 2 && (
        <div className="space-y-4">
          <Rows rows={[['Withdrawal amount', rupees(amount)], ['Transfer method', WAY[to.view.method]], ['Account', accountLine(to.view)], ['Account holder', to.view.holder_name], ['Simulated fee', wallet.fee ? rupees(wallet.fee) : 'None'], ['You receive', rupees(amount - wallet.fee)]]} />
          <p className="text-sm text-mute">This is a simulation. No real money moves.</p>
          <Problem text={problem} />
          <div className="flex justify-between gap-3"><Button variant="ghost" disabled={busy} onClick={() => setStep(1)}>Back</Button><Button busy={busy} onClick={confirm}>Confirm Withdrawal</Button></div>
        </div>
      )}
      {step === 3 && <Status first={sent} onDone={onDone} />}
    </div>
  );
}
